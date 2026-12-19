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
