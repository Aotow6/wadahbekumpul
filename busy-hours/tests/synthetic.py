"""Data sintetis dengan pola yang diketahui, untuk menguji model."""
import math
import random
from datetime import date

from app.models import DayProfile

OPEN, CLOSE = 9, 22   # jam 09:00 - 21:59


def base_rate(weekday: int, hour: int) -> float:
    """Rata-rata transaksi per jam. Hari kerja: puncak 12-13 & 16; Sabtu/Minggu: puncak 19-20."""
    if not OPEN <= hour < CLOSE:
        return 0.0
    bump = lambda c, w, a: a * math.exp(-((hour - c) ** 2) / (2 * w ** 2))
    if weekday >= 5:
        return 2 + bump(19.5, 1.2, 14) + bump(14, 2, 3)
    return 2 + bump(12.5, 1.0, 9) + bump(16, 1.2, 5)


def poisson(rng: random.Random, lam: float) -> int:
    if lam <= 0:
        return 0
    L, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= L:
            return k
        k += 1


def make_day(day: date, noise: bool = True, closed: bool = False) -> DayProfile:
    rng = random.Random(day.toordinal())
    tx, cups, sales = [], [], []
    for h in range(24):
        lam = 0.0 if closed else base_rate(day.weekday(), h)
        n = poisson(rng, lam) if noise else round(lam)
        tx.append(float(n))
        cups.append(float(n * 2))
        sales.append(float(n * 40000))
    return DayProfile(day, tuple(tx), tuple(cups), tuple(sales))
