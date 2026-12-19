import datetime as dt
import importlib.util
import json
from pathlib import Path
import unittest
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('updater', ROOT / 'scripts/update_market.py')
updater = importlib.util.module_from_spec(spec)
spec.loader.exec_module(updater)


class ReportParserTest(unittest.TestCase):
    def setUp(self):
        self.profile = json.loads((ROOT / 'tests/fixtures/marked.json').read_text())
        self.now = dt.datetime(2026, 12, 19, tzinfo=dt.timezone.utc)

    def test_selects_price_columns_and_keeps_source_date(self):
        text = "Last businessday: 18 Dec 26\n955299 4'59 96.21 0.89\n39 955655 4% NYK SDO 2049 A 113.25 707.15 98.52\n"
        result = updater.parse_report(text, self.profile, self.now)
        bonds = {b['isin']: b for b in result['bonds']}
        self.assertEqual(bonds['DK0009552994']['calculationPrice'], 96.01)
        self.assertEqual(bonds['DK0009556557']['calculationPrice'], 98.32)
        self.assertEqual(bonds['DK0009556557']['quoteDate'], '2026-12-18')
        self.assertIsNone(bonds['DK0009556557']['open'])

    def test_never_reads_issuance_as_price(self):
        with self.assertRaises(ValueError):
            updater.parse_report("Last businessday: 18 Dec 26\n9 955299 4% NYK E 2059 106.09\n", self.profile, self.now)

    def test_rejects_missing_or_future_report_date(self):
        for date in ['', 'Last businessday: 20 Dec 26']:
            with self.assertRaises(ValueError):
                updater.parse_report(date + "\n955299 4'59 96.21 0.89\n", self.profile, self.now)

    def test_missing_current_price_clears_previous_quote(self):
        result = updater.parse_report("Last businessday: 18 Dec 26\n955299 4'59 96.21 0.89\n", self.profile, self.now)
        bond = next(b for b in result['bonds'] if b['isin'] == 'DK0009556557')
        self.assertIsNone(bond['calculationPrice'])
        self.assertIsNone(bond['quoteDate'])


class MarketMergeTest(unittest.TestCase):
    def setUp(self):
        self.previous = json.loads((ROOT / 'tests/fixtures/marked.json').read_text())
        self.now = dt.datetime(2026, 12, 19, 21, tzinfo=dt.timezone.utc)
        self.previous['loanProducts'] = [{'product': 'F5', 'maxYears': 30, 'rate': 3.2,
                                         'cashLoan': True, 'open': True, 'quoteDate': '2026-12-18'}]

    def test_partial_report_keeps_missing_bonds_and_cash_loan_rates(self):
        report = updater.parse_report("Last businessday: 18 Dec 26\n955299 4'59 96.21 0.89\n", self.previous, self.now)
        report['loanProducts'] = []
        result = updater.merge_market(self.previous, report, self.now, ['Kursservice: TimeoutError'])
        kept = next(b for b in result['bonds'] if b['isin'] == 'DK0009556557')
        original = next(b for b in self.previous['bonds'] if b['isin'] == kept['isin'])
        self.assertEqual(kept['calculationPrice'], original['calculationPrice'])
        self.assertEqual(kept['quoteDate'], original['quoteDate'])
        self.assertTrue(kept['retained'])
        self.assertEqual(result['loanProducts'][0]['rate'], 3.2)
        self.assertTrue(result['loanProducts'][0]['retained'])
        self.assertTrue(result['lastSearch']['partial'])

    def test_older_report_does_not_replace_a_newer_official_quote(self):
        old = self.previous['bonds'][0]
        old.update(calculationPrice=95.87, quoteDate='2026-12-19', referenceOnly=False)
        incoming = {'bonds': [dict(old, calculationPrice=96.01, quoteDate='2026-12-18', referenceOnly=True)]}
        result = updater.merge_market(self.previous, incoming, self.now, [])
        kept = result['bonds'][0]
        self.assertEqual(kept['calculationPrice'], 95.87)
        self.assertEqual(kept['quoteDate'], '2026-12-19')
        self.assertFalse(kept['referenceOnly'])
        self.assertEqual(kept['retainedReason'], 'older_quote')

    def test_failed_search_never_advances_quote_or_retrieval_dates(self):
        result = updater.merge_market(self.previous, None, self.now, ['TimeoutError'])
        self.assertFalse(result['lastSearch']['success'])
        self.assertEqual(result['retrievedAt'], self.previous['retrievedAt'])
        self.assertEqual(result['bonds'][0]['quoteDate'], self.previous['bonds'][0]['quoteDate'])
        self.assertEqual(len(result['history']), 1)
        again = updater.merge_market(result, None, self.now + dt.timedelta(hours=1), ['TimeoutError'])
        self.assertEqual(again['history'], result['history'])

    def test_closed_series_is_not_reopened_by_report_or_missing_price(self):
        self.previous['bonds'][0]['open'] = False
        report = dict(self.previous['bonds'][0], open=None, referenceOnly=True)
        result = updater.merge_market(self.previous, {'bonds': [report]}, self.now, [])
        self.assertFalse(result['bonds'][0]['open'])
        closed = dict(self.previous['bonds'][1], open=False, calculationPrice=None)
        result = updater.merge_market(self.previous, {'bonds': [closed]}, self.now, [])
        self.assertFalse(result['bonds'][1]['open'])

    def test_new_quotes_are_recorded_once_and_history_contains_only_market_fields(self):
        quote = dict(self.previous['bonds'][0], calculationPrice=97.5, quoteDate='2026-12-19', referenceOnly=False)
        result = updater.merge_market(self.previous, {'bonds': [quote]}, self.now, [])
        self.assertEqual(len(result['history']), 2)
        self.assertEqual(result['history'][-1]['at'], self.now.isoformat())
        self.assertEqual(result['bonds'][0]['lastConfirmedAt'], self.now.isoformat())
        again = updater.merge_market(result, {'bonds': [quote]}, self.now + dt.timedelta(hours=1), [])
        self.assertEqual(again['history'], result['history'])
        fields = {'key', 'price', 'rate', 'quoteDate', 'cashLoan', 'referenceOnly', 'source'}
        for observation in result['history']:
            self.assertEqual(set(observation), {'at', 'quotes'})
            for item in observation['quotes']:
                self.assertEqual(set(item), fields)

    def test_future_or_invalid_quote_keeps_the_previous_value(self):
        for changes in [{'quoteDate': '2026-12-20'}, {'quoteDate': None}, {'calculationPrice': float('nan')}]:
            incoming = dict(self.previous['bonds'][0], **changes)
            result = updater.merge_market(self.previous, {'bonds': [incoming]}, self.now, [])
            self.assertEqual(result['bonds'][0]['calculationPrice'], self.previous['bonds'][0]['calculationPrice'])
            self.assertEqual(result['bonds'][0]['quoteDate'], self.previous['bonds'][0]['quoteDate'])
            self.assertTrue(result['bonds'][0]['retained'])

    def test_history_is_bounded_without_changing_the_latest_observation(self):
        self.previous['history'] = [{'at': f'entry-{i}', 'quotes': []} for i in range(190)]
        result = updater.merge_market(self.previous, None, self.now, [])
        self.assertEqual(len(result['history']), 180)
        self.assertEqual(result['history'][-1]['at'], self.now.isoformat())
