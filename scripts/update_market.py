"""Hent kun offentlige kursdata. Ingen profil- eller kontodata sendes til kilderne."""
import datetime as dt
import json
from pathlib import Path
import re
import subprocess
import tempfile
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


def update():
    path = ROOT / 'data/marked.json'
    previous = json.loads(path.read_text())
    now = dt.datetime.now(dt.timezone.utc)
    business_date = now.date()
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
        market = dict(previous, **json.loads(result.stdout))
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
            market = parse_report(result.stdout.decode('utf-8'), previous, now)
        except Exception as error:
            errors.append(f'Markedsrapport: {type(error).__name__}')
            market = previous
    # En mislykket søgning opdaterer aldrig kursernes datoer eller retrievedAt.
    market['lastSearch'] = {'at': now.isoformat(), 'success': market is not previous, 'errors': errors}
    path.write_text(json.dumps(market, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(market['lastSearch'], ensure_ascii=False))


if __name__ == '__main__':
    update()
