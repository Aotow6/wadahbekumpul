import unittest
from datetime import date

import pandas as pd
from fastapi import HTTPException

from api_ds.main import (
    ForecastDailyRecord,
    ForecastHistory,
    ForecastHourlyRecord,
    _gabungkan_riwayat_db,
)
from wadah import fitur as F
from wadah.olah_data import URUTAN_HARI


class ForecastDatabaseMergeTests(unittest.TestCase):
    def setUp(self):
        dates = pd.date_range('2026-10-04', '2026-10-10')
        self.data = {
            'harian': pd.DataFrame({
                'tanggal': dates,
                'jumlah_struk': 99,
                'gelas': 99,
                'qty_item': 99,
                'omzet_bersih_rp': 99000,
                'laba_kotor_rp': 0,
                'hari': dates.day_of_week.map(dict(enumerate(URUTAN_HARI))),
                'beroperasi': 1,
            }),
            'dataset_jam': pd.DataFrame([
                {
                    'tanggal': tanggal,
                    'jam': jam,
                    'jumlah_struk': 99,
                    'qty_item': 99,
                    'omzet_rp': 99000,
                    'hari': URUTAN_HARI[tanggal.day_of_week],
                    'dow': tanggal.day_of_week,
                    'is_weekend': int(tanggal.day_of_week >= 5),
                }
                for tanggal in dates
                for jam in F.URUTAN_JAM
            ]),
        }

    def test_database_replaces_overlapping_csv_dates_and_fills_missing_days(self):
        riwayat = ForecastHistory(
            covered_from=date(2026, 10, 7),
            data_through=date(2026, 10, 10),
            harian=[
                ForecastDailyRecord(tanggal=date(2026, 10, 7), jumlah_struk=8, gelas=12,
                                    qty_item=12, omzet_rp=120000),
                ForecastDailyRecord(tanggal=date(2026, 10, 9), jumlah_struk=10, gelas=15,
                                    qty_item=15, omzet_rp=150000),
                ForecastDailyRecord(tanggal=date(2026, 10, 10), jumlah_struk=6, gelas=9,
                                    qty_item=9, omzet_rp=90000),
            ],
            per_jam=[
                ForecastHourlyRecord(tanggal=date(2026, 10, 7), jam=20, jumlah_struk=4,
                                     qty_item=6, omzet_rp=60000),
            ],
        )

        per_jam, harian, data_through = _gabungkan_riwayat_db(self.data, riwayat)

        self.assertEqual(data_through, date(2026, 10, 10))
        self.assertFalse(harian['tanggal'].duplicated().any())
        self.assertEqual(int(harian.loc[harian['tanggal'] == '2026-10-06', 'jumlah_struk'].iloc[0]), 99)
        self.assertEqual(int(harian.loc[harian['tanggal'] == '2026-10-07', 'jumlah_struk'].iloc[0]), 8)
        self.assertEqual(int(harian.loc[harian['tanggal'] == '2026-10-08', 'jumlah_struk'].iloc[0]), 0)
        self.assertEqual(int(harian.loc[harian['tanggal'] == '2026-10-09', 'jumlah_struk'].iloc[0]), 10)
        self.assertEqual(len(per_jam[per_jam['tanggal'] == '2026-10-07']), len(F.URUTAN_JAM))
        self.assertEqual(
            int(per_jam.loc[
                (per_jam['tanggal'] == '2026-10-07') & (per_jam['jam'] == 20),
                'jumlah_struk',
            ].iloc[0]),
            4,
        )

    def test_rejects_incomplete_database_coverage_metadata(self):
        riwayat = ForecastHistory(covered_from=date(2026, 10, 7))
        with self.assertRaises(HTTPException):
            _gabungkan_riwayat_db(self.data, riwayat)


if __name__ == '__main__':
    unittest.main()
