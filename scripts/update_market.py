"""Hent kun offentlige kursdata. Ingen profil- eller kontodata sendes til kilderne."""
import datetime as dt
import json
from pathlib import Path
import re
import subprocess
import tempfile
from zoneinfo import ZoneInfo
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REPORT = 'https://www.nykredit.dk/globalassets/markets/ftp/markets/dk/fixed-income/morgenrapportdk.pdf'
API = 'https://gateway.api.nykredit.it/mortgage-product-and-price-overview/get-bond-products-and-prices'
QUERY = 'danishMortgageBondType==SDO;denominationCurrency==DKK;lifeCycleStatus==AVAILABLE'
MONTHS = dict(zip(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], range(1, 13)))


def download(url, accept):
    request = urllib.request.Request(url, headers={'Accept': accept, 'User-Agent': 'Huslaan-public-market-refresh/1.0'})
    with urllib.request.urlopen(request, timeout=20) as response:
        data = response.read(12_000_001)
    if len(data) > 12_000_000:
        raise ValueError('Kildens svar er for stort')
    return data


def parse_report(text, previous, now):
    stamp = re.search(r'Last\s+business\s*day\s*:\s*(\d{1,2})\s+([A-Za-z]{3})\s+(\d{2,4})', text, re.I)
    if not stamp:
        raise ValueError('Rapporten mangler en entydig handelsdato')
    day, month, year = stamp.groups()
    year = int(year) + (2000 if len(year) == 2 else 0)
    date = dt.date(year, MONTHS[month.title()], int(day))
    if date > now.date():
        raise ValueError('Rapportens dato ligger i fremtiden')
    bonds = []
    for old in previous['bonds']:
        code = old['isin'][5:11]
        # Callable-tabellen har kurs umiddelbart efter kupon og obligationsår.
        found = re.search(rf'^\s*{code}\s+\d+(?:\.\d+)?[\'’]\d{{2}}\s+(\d+\.\d+)\s', text, re.M)
        page, kind = 3, 'Markedsreference, Callable mortgage bonds'
        if not found:
            # Kun en entydig annuitetsrække i handelslisten. Aldrig issuance-beløb.
            found = re.search(rf'^\s*\d+\s+{code}\s+\d+(?:\.\d+)?%\s+NYK\s+SDO\s+\d{{4}}\s+A\s+[\d.]+\s+(?:[\d.]+|-)\s+(\d+\.\d+)\s*$', text, re.M)
            page, kind = 6, 'Handelsreference, most traded bonds'
        bond = dict(old, open=None, referencePrice=None, calculationPrice=None, quoteDate=None)
        if found:
            price = float(found.group(1))
            if not 1 < price < 150:
                raise ValueError('Ugyldig referencekurs')
            bond.update(referencePrice=price, calculationPrice=round(price - .20, 4), quoteDate=date.isoformat(),
                        source=f'{REPORT}#page={page}', referenceOnly=True, priceKind=kind)
        bonds.append(bond)
    if not any(b['calculationPrice'] for b in bonds):
        raise ValueError('Ingen entydig kurs på en af de fulgte serier')
    return dict(previous, retrievedAt=now.isoformat(), method='official_report', provider='Nykredit Markets, Market Update', source=REPORT, bonds=bonds)


def valid_quote(quote, now, cash_loan=False):
    try:
        date = dt.date.fromisoformat(quote.get('quoteDate') or '')
        value = quote.get('rate') if cash_loan else quote.get('calculationPrice')
        return (date <= now.astimezone(ZoneInfo('Europe/Copenhagen')).date()
                and isinstance(value, (int, float)) and not isinstance(value, bool)
                and (0 <= value < 100 if cash_loan else 0 < value < 150))
    except (ValueError, TypeError):
        return False


def quote_key(quote, cash_loan=False):
    return f"{quote.get('product')}:{quote.get('maxYears')}" if cash_loan else quote['isin']


def merge_quotes(previous, incoming, now, cash_loan=False):
    """Bevar den nyeste brugbare observation pr. lån, uden at ændre dens kursdato."""
    old = {quote_key(q, cash_loan): q for q in previous}
    new = {quote_key(q, cash_loan): q for q in incoming}
    result, accepted = [], 0
    for key in dict.fromkeys([*old, *new]):
        before, candidate = old.get(key), new.get(key)
        usable = candidate is not None and valid_quote(candidate, now, cash_loan)
        older = usable and before and valid_quote(before, now, cash_loan) and candidate['quoteDate'] < before['quoteDate']
        if usable and not older:
            kept = dict(candidate, retained=False, lastConfirmedAt=now.isoformat())
            # En rapport er ikke dokumentation for genåbning af en lukket serie.
            if candidate.get('referenceOnly') and before and before.get('open') is False:
                kept['open'] = False
            accepted += 1
        elif before:
            kept = dict(before, retained=True, retainedReason='older_quote' if older else 'missing_quote')
            if candidate and candidate.get('open') is False:
                kept['open'] = False
        else:
            kept = dict(candidate, retained=True, retainedReason='missing_quote')
        result.append(kept)
    return result, accepted


def history_snapshot(market, now):
    quotes = []
    for cash_loan, items in [(False, market.get('bonds', [])), (True, market.get('loanProducts', []))]:
        for q in items:
            if q.get('open') is False or not valid_quote(q, now, cash_loan):
                continue
            quotes.append({'key': quote_key(q, cash_loan), 'price': None if cash_loan else q['calculationPrice'],
                           'rate': q['rate'], 'quoteDate': q['quoteDate'], 'cashLoan': cash_loan,
                           'referenceOnly': bool(q.get('referenceOnly')), 'source': q.get('source')})
    return sorted(quotes, key=lambda q: q['key'])


def merge_market(previous, incoming, now, errors):
    incoming = incoming or {}
    bonds, bond_count = merge_quotes(previous.get('bonds', []), incoming.get('bonds', []), now)
    loans, loan_count = merge_quotes(previous.get('loanProducts', []), incoming.get('loanProducts', []), now, True)
    accepted = bond_count + loan_count
    market = dict(previous, **{k: v for k, v in incoming.items() if k not in ['bonds', 'loanProducts', 'history', 'lastSearch']})
    market.update(bonds=bonds, loanProducts=loans)
    market['retrievedAt'] = now.isoformat() if accepted else previous.get('retrievedAt')
    retained = sum(bool(q.get('retained')) and valid_quote(q, now, cash) for cash, items in [(False, bonds), (True, loans)] for q in items)
    market['lastSearch'] = {'at': now.isoformat(), 'success': bool(accepted), 'partial': bool(retained and accepted),
                            'accepted': accepted, 'retained': retained, 'errors': errors}
    history = list(previous.get('history', []))
    if not history:
        snapshot = history_snapshot(previous, now)
        if snapshot:
            history.append({'at': previous.get('retrievedAt') or now.isoformat(), 'quotes': snapshot})
    snapshot = history_snapshot(market, now)
    if snapshot and (not history or snapshot != history[-1]['quotes']):
        history.append({'at': now.isoformat(), 'quotes': snapshot})
    market['history'] = history[-180:]
    return market


def update():
    path = ROOT / 'data/marked.json'
    previous = json.loads(path.read_text())
    now = dt.datetime.now(dt.timezone.utc)
    business_date = now.astimezone(ZoneInfo('Europe/Copenhagen')).date()
    while business_date.weekday() > 4:
        business_date -= dt.timedelta(days=1)
    errors = []
    try:
        raw = download(f'{API}?{urllib.parse.urlencode({"query": QUERY, "businessDate": business_date.isoformat()})}', 'application/json;v=1')
        data = json.loads(raw)
        try:
            loans = download(f'{API.replace("get-bond-products-and-prices", "get-loan-products-and-prices")}?{urllib.parse.urlencode({"query": QUERY, "businessDate": business_date.isoformat()})}', 'application/json;v=1')
            data['loanProductsAndPrices'] = json.loads(loans).get('loanProductsAndPrices', [])
        except Exception as error:
            errors.append(f'Kontantlånsrenter: {type(error).__name__}')
            data['loanProductsAndPrices'] = []
        raw = json.dumps(data).encode('utf-8')
        command = "import fs from 'node:fs'; import {normaliseOfficial} from './market.mjs'; process.stdout.write(JSON.stringify(normaliseOfficial(JSON.parse(fs.readFileSync(0,'utf8')))));"
        result = subprocess.run(['node', '--input-type=module', '-e', command], input=raw, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, cwd=ROOT, timeout=20)
        incoming = json.loads(result.stdout)
    except Exception as error:
        errors.append(f'Kursservice: {type(error).__name__}')
        try:
            pdf = download(REPORT, 'application/pdf')
            if not pdf.startswith(b'%PDF'):
                raise ValueError('Kilden returnerede ikke PDF')
            with tempfile.TemporaryDirectory() as folder:
                source = Path(folder) / 'market.pdf'
                source.write_bytes(pdf)
                result = subprocess.run(['pdftotext', '-layout', str(source), '-'], check=True, stdout=subprocess.PIPE, timeout=20)
            incoming = parse_report(result.stdout.decode('utf-8'), previous, now)
            # Rapporten opdaterer ikke kontantlånsrenterne.
            incoming['loanProducts'] = []
        except Exception as error:
            errors.append(f'Markedsrapport: {type(error).__name__}')
            incoming = None
    market = merge_market(previous, incoming, now, errors)
    path.write_text(json.dumps(market, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(market['lastSearch'], ensure_ascii=False))


if __name__ == '__main__':
    update()
