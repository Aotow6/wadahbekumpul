from datetime import date, timedelta

import pytest

from app.config import ForecastConfig
from app.forecast import (InsufficientDataError, backtest, build_forecast, busy_windows, classify,
                          hampel_clip, history_dates, open_mask, recency_weights, smooth_values,
                          weighted_mean_std)
from app.models import DayProfile
from tests.synthetic import make_day

CFG = ForecastConfig()
TODAY = date(2026, 12, 9)          # Rabu
SAT = date(2026, 12, 12)           # Sabtu depan
WED = date(2026, 12, 16)           # Rabu depan


def profiles_for(target, weeks=8, **kw):
    return {d: make_day(d, **kw) for d in history_dates(target, TODAY, weeks)}


def test_history_dates_are_same_weekday_and_past():
    dates = history_dates(SAT, TODAY, 8)
    assert len(dates) == 8 and all(d.weekday() == 5 for d in dates)
    assert all(d < TODAY for d in dates) and dates[0] > dates[-1]
    # target hari ini: hari ini sendiri tidak dipakai
    assert history_dates(TODAY, TODAY, 3)[0] == TODAY - timedelta(days=7)
    # target jauh di masa depan: tetap memakai data yang sudah ada
    far = history_dates(TODAY + timedelta(days=50), TODAY, 4)
    assert all(d < TODAY and d.weekday() == (TODAY + timedelta(days=50)).weekday() for d in far)


def test_recent_weeks_weigh_more():
    w = recency_weights(SAT, [SAT - timedelta(days=7), SAT - timedelta(days=35)], 4)
    assert w[0] > w[1] and abs(w[0] / w[1] - 2 ** (4 / 4)) < 1e-9
    mean, _ = weighted_mean_std([10, 0], w)
    assert mean > 5   # condong ke data terbaru


def test_hampel_clips_outlier_but_keeps_small_samples():
    clipped = hampel_clip([5, 6, 5, 7, 6, 60], 3)
    assert max(clipped) < 20
    assert hampel_clip([5, 60, 5], 3) == [5, 60, 5]
    assert hampel_clip([4, 4, 4, 4, 90], 3) == [4, 4, 4, 4, 90]   # MAD = 0 -> tidak diubah


def test_open_mask_ignores_stray_transactions_and_respects_override():
    days = [make_day(date(2026, 11, 7) - timedelta(days=7 * i), noise=False) for i in range(8)]
    stray = list(days[0].transactions)
    stray[3] = 1.0                                    # satu transaksi susulan jam 03:00
    days[0] = DayProfile(days[0].day, tuple(stray), days[0].cups, days[0].sales)
    mask = open_mask(days, CFG)
    assert not mask[3] and mask[12] and not mask[8] and mask[21]
    forced = open_mask(days, ForecastConfig(open_hour=10, close_hour=20))
    assert [h for h in range(24) if forced[h]] == list(range(10, 20))


def test_smoothing_does_not_leak_into_closed_hours():
    mask = [10 <= h < 14 for h in range(24)]
    vals = [0.0] * 24
    vals[10:14] = [4, 8, 8, 4]
    out = smooth_values(vals, mask, 0.5)
    assert all(out[h] == 0 for h in range(24) if not mask[h])
    assert out[10] > 4 and abs(sum(out) - sum(vals)) < 3


def test_classify_and_windows():
    mask = [8 <= h < 20 for h in range(24)]
    vals = [0.0] * 24
    for h, v in zip(range(8, 20), [2, 2, 2, 3, 9, 10, 3, 2, 8, 9, 2, 2]):
        vals[h] = v
    levels, _ = classify(vals, mask, CFG)
    assert levels[2] == "tutup" and levels[8] == "sepi" and levels[13] == "sangat_ramai"
    wins = busy_windows(levels, vals)
    assert [(w.start_hour, w.end_hour) for w in wins] == [(12, 14), (16, 18)]
    assert wins[0].level == "sangat_ramai"


def test_forecast_finds_known_peaks():
    fc = build_forecast(SAT, TODAY, profiles_for(SAT), CFG, weeks=8, metric="transactions",
                        smooth=True, source="hourly")
    assert fc.weekday == "Sabtu" and len(fc.hours) == 24
    assert fc.peak.hour in (19, 20) and set(fc.peak.top_hours) & {19, 20}
    assert fc.hours[3].level == "tutup" and fc.hours[9].level in ("sepi", "normal")
    assert any(w.start_hour <= 19 < w.end_hour for w in fc.busy_windows)
    assert fc.data_quality.confidence == "tinggi" and fc.data_quality.weeks_used == 8

    wd = build_forecast(WED, TODAY, profiles_for(WED), CFG, weeks=8, metric="transactions",
                        smooth=True, source="hourly")
    assert wd.peak.hour in (12, 13)
    assert {w.start_hour for w in wd.busy_windows} & {11, 12, 13, 15, 16}


def test_metrics_are_consistent():
    fc = build_forecast(SAT, TODAY, profiles_for(SAT, noise=False), CFG, weeks=4,
                        metric="sales", smooth=False, source="hourly")
    h = fc.hours[19]
    assert h.expected.cups == pytest.approx(h.expected.transactions * 2, abs=0.2)
    assert h.expected.sales == pytest.approx(h.expected.transactions * 40000, rel=0.02)


def test_closed_days_are_skipped_and_reported():
    profiles = profiles_for(SAT)
    closed_day = history_dates(SAT, TODAY, 8)[1]
    profiles[closed_day] = make_day(closed_day, closed=True)
    del profiles[history_dates(SAT, TODAY, 8)[4]]              # satu hari gagal diambil
    fc = build_forecast(SAT, TODAY, profiles, CFG, weeks=8, metric="transactions",
                        smooth=True, source="hourly")
    assert fc.data_quality.skipped_closed_dates == [closed_day]
    assert len(fc.data_quality.missing_dates) == 1 and fc.data_quality.weeks_used == 6
    assert len(fc.warnings) == 2


def test_insufficient_data_and_low_confidence():
    empty = {d: make_day(d, closed=True) for d in history_dates(SAT, TODAY, 8)}
    with pytest.raises(InsufficientDataError):
        build_forecast(SAT, TODAY, empty, CFG, weeks=8, metric="transactions", smooth=True, source="hourly")
    few = {d: make_day(d) for d in history_dates(SAT, TODAY, 2)}
    fc = build_forecast(SAT, TODAY, few, CFG, weeks=2, metric="transactions", smooth=True, source="hourly")
    assert fc.data_quality.confidence == "rendah" and fc.accuracy is None
    assert any("kurang dari 3 minggu" in w for w in fc.warnings)


def test_backtest_beats_copy_last_week_baseline():
    valid = sorted(profiles_for(SAT, weeks=10).values(), key=lambda p: p.day)
    acc = backtest(valid, CFG, "transactions")
    assert acc is not None and acc.folds == 7
    assert acc.wape < acc.baseline_wape
    assert 0 <= acc.peak_hit_rate <= 1
