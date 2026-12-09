from datetime import datetime, timezone

from app.config import PromoConfig
from app.models import Menu, MenuSales
from app.recommender import recommend, reference_units, slowness

CFG = PromoConfig()


def _menus():
    return [
        Menu(1, "Kopi Susu", "Kopi", 18000, 6000),
        Menu(2, "Americano", "Kopi", 15000, 3000),
        Menu(3, "Matcha Latte", "Non-Kopi", 28000, 10000),
        Menu(4, "Roti Bakar", "Snack", 20000, 19000),   # margin tipis
        Menu(5, "Es Teh", "Non-Kopi", 8000, None),      # HPP belum ada
    ]


def _sales():
    return {1: MenuSales(1, 9, 162000), 2: MenuSales(2, 3, 45000),
            3: MenuSales(3, 1, 28000), 5: MenuSales(5, 2, 16000)}


def test_slowest_first_and_discount_rules():
    recs, skipped, warnings = recommend(_menus(), _sales(), CFG, days=14, top_n=3)
    assert [r.menu_id for r in recs] == [3, 5, 2]          # 0 terjual (id 4) dilewati
    assert [s.menu_id for s in skipped] == [4]
    assert not warnings

    matcha = recs[0]                                        # mahal -> persen, 15%
    assert (matcha.discount.type, matcha.discount.value) == ("percent", 15)
    assert matcha.promo_price == 24000 and matcha.discount.amount_rp == 4000

    es_teh = recs[1]                                        # murah -> nominal, bawah rentang
    assert es_teh.discount.type == "nominal" and es_teh.discount.amount_rp == 2000
    assert es_teh.margin_checked is False and es_teh.promo_margin_pct is None


def test_discount_always_within_configured_ranges():
    menus = [Menu(i, f"M{i}", "X", p, 1000) for i, p in enumerate([12000, 22000, 30000, 45000], 1)]
    sales = {1: MenuSales(1, 0), 2: MenuSales(2, 1), 3: MenuSales(3, 10), 4: MenuSales(4, 20)}
    recs, _, _ = recommend(menus, sales, CFG, days=7, top_n=4)
    for r in recs:
        d = r.discount
        if d.type == "nominal":
            assert 2000 <= d.amount_rp <= 3000
        else:
            assert 10 <= d.value <= 20
        assert r.promo_price % 500 == 0 and 0 < r.promo_price < r.original_price


def test_forced_modes():
    recs, _, _ = recommend(_menus(), _sales(), CFG, days=14, top_n=2, mode="nominal")
    assert all(r.discount.type == "nominal" for r in recs)
    recs, _, _ = recommend(_menus(), _sales(), CFG, days=14, top_n=2, mode="percent")
    assert all(r.discount.type == "percent" for r in recs)


def test_margin_guard_caps_discount():
    menus = [Menu(1, "Tipis", "X", 20000, 13000), Menu(2, "Laris", "X", 10000, 1000)]
    sales = {1: MenuSales(1, 1), 2: MenuSales(2, 50)}
    recs, _, _ = recommend(menus, sales, CFG, days=14, top_n=1)
    r = recs[0]
    assert r.capped and r.promo_margin_pct >= CFG.min_margin
    assert r.discount.amount_rp < 2000


def test_no_sales_returns_empty_with_warning():
    recs, skipped, warnings = recommend(_menus(), {}, CFG, days=14)
    assert recs == [] and skipped == [] and warnings


def test_tie_break_prefers_lower_revenue_then_older_sale():
    menus = [Menu(1, "A", "X", 10000, 1000), Menu(2, "B", "X", 10000, 1000), Menu(3, "C", "X", 10000, 1000)]
    old = datetime(2026, 1, 1, tzinfo=timezone.utc)
    new = datetime(2026, 2, 1, tzinfo=timezone.utc)
    sales = {1: MenuSales(1, 2, 20000, new), 2: MenuSales(2, 2, 20000, old), 3: MenuSales(3, 9, 90000, new)}
    recs, _, _ = recommend(menus, sales, CFG, days=7, top_n=2)
    assert [r.menu_id for r in recs] == [2, 1]


def test_helpers():
    assert reference_units([0, 0, 0, 4, 6]) == 5.0         # median 0 -> rata-rata yang laku
    assert slowness(0, 5) == 1.0 and slowness(5, 5) == 0.0 and slowness(10, 5) == 0.0
