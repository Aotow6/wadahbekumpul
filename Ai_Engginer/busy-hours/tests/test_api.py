from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx
from fastapi.testclient import TestClient

from app.client import CafeClient
from app.config import Settings
from app.main import create_app
from tests.synthetic import make_day

WITA = ZoneInfo("Asia/Makassar")
TODAY = datetime.now(WITA).date()


class FakeCafe:
    """Meniru API kafe: login, /dashboard/hourly, /transactions."""

    def __init__(self, expire_first_token=False, empty=False):
        self.logins = 0
        self.hourly_calls = 0
        self.tx_calls = 0
        self.expire_first_token = expire_first_token
        self.empty = empty

    def _day(self, iso):
        d = datetime.fromisoformat(iso).date()
        return make_day(d, closed=self.empty)

    def handler(self, request: httpx.Request) -> httpx.Response:
        assert request.url.path.startswith("/api/v1/"), request.url.path
        path = request.url.path.removeprefix("/api/v1")
        ok = lambda data: httpx.Response(200, json={"status": "success", "data": data})
        if path == "/auth/admin-login":
            self.logins += 1
            return ok({"token": f"tok{self.logins}"})
        if self.expire_first_token and request.headers["authorization"] == "Bearer tok1":
            return httpx.Response(401, json={"status": "fail", "message": "Token kedaluwarsa"})
        day = self._day(request.url.params["date"])
        if path == "/dashboard/hourly":
            self.hourly_calls += 1
            hours = [{"hour": h, "transactions": int(day.transactions[h]), "sales": int(day.sales[h]),
                      "cups": int(day.cups[h])} for h in range(24)]
            return ok({"date": day.day.isoformat(), "peak_hour": None, "hours": hours})
        if path == "/transactions":
            self.tx_calls += 1
            txs = []
            for h in range(24):
                for i in range(int(day.transactions[h])):
                    when = datetime(day.day.year, day.day.month, day.day.day, h, 10 + i % 40, tzinfo=WITA)
                    txs.append({"id": f"{day.day:%m%d}{h}{i}", "status": "SELESAI",
                                "occurred_at": when.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
                                "total_amount": 40000, "cups": 2})
            return ok(txs)
        return httpx.Response(404, json={"status": "fail", "message": "tidak ditemukan"})


def make_app(fake: FakeCafe, gemini_client=None, **overrides):
    settings = Settings(cafe_admin_id=1, cafe_admin_pin="1234", **overrides)
    http = httpx.AsyncClient(transport=httpx.MockTransport(fake.handler), base_url="https://cafe.test/api/v1/")
    return create_app(CafeClient(settings, http), settings, gemini_client)


class FakeGemini:
    is_configured = True

    async def explain_day(self, forecast):
        return "Puncak diperkirakan pada jam 20.00.", []

    async def explain_week(self, forecast):
        return "Pola puncak mingguan relatif konsisten.", []


def next_weekday(weekday: int):
    d = TODAY + timedelta(days=1)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d


def test_dashboard_and_assets_are_served():
    with TestClient(make_app(FakeCafe())) as c:
        page = c.get("/")
        script = c.get("/ui/app.js")
        style = c.get("/ui/style.css")

    assert page.status_code == 200 and "Insight Gemini + hari libur" in page.text
    assert script.status_code == 200 and "params.set('ai','true')" in script.text
    assert "function heatmap(forecasts,metric)" in script.text
    assert "?v=heatmap-1" in page.text
    assert "Asia/Makassar" in script.text
    assert style.status_code == 200 and ".workspace" in style.text


def test_busy_hours_end_to_end_and_cache():
    fake = FakeCafe()
    saturday = next_weekday(5)
    with TestClient(make_app(fake)) as c:
        r = c.get("/api/v1/forecast/busy-hours", params={"date": saturday.isoformat()})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "success"
        d = body["data"]
        assert d["weekday"] == "Sabtu" and len(d["hours"]) == 24
        assert d["peak"]["hour"] in (19, 20)
        assert d["data_quality"]["weeks_used"] == 8 and d["data_quality"]["confidence"] == "tinggi"
        assert d["accuracy"]["folds"] == 5 and d["accuracy"]["wape"] < d["accuracy"]["baseline_wape"]
        assert fake.logins == 1 and fake.hourly_calls == 8

        c.get("/api/v1/forecast/busy-hours", params={"date": saturday.isoformat(), "metric": "sales"})
        assert fake.hourly_calls == 8          # hari lampau di-cache


def test_gemini_insight_is_opt_in_and_added_to_daily_forecast():
    fake = FakeCafe()
    saturday = next_weekday(5)
    with TestClient(make_app(fake, gemini_client=FakeGemini())) as c:
        r = c.get(
            "/api/v1/forecast/busy-hours",
            params={"date": saturday.isoformat(), "ai": "true"},
        )

    assert r.status_code == 200, r.text
    assert r.json()["data"]["ai_insight"] == "Puncak diperkirakan pada jam 20.00."


def test_gemini_insight_requires_server_key_before_fetching_data():
    fake = FakeCafe()
    with TestClient(make_app(fake)) as c:
        r = c.get("/api/v1/forecast/busy-hours", params={"ai": "true"})

    assert r.status_code == 503
    assert "GEMINI_API_KEY" in r.json()["message"]
    assert fake.hourly_calls == 0


def test_gemini_week_insight_is_returned_separately_from_daily_forecasts():
    with TestClient(make_app(FakeCafe(), gemini_client=FakeGemini())) as c:
        r = c.get("/api/v1/forecast/week", params={"days": 3, "weeks": 4, "ai": "true"})

    assert r.status_code == 200, r.text
    data = r.json()["data"]
    assert data["ai_insight"] == "Pola puncak mingguan relatif konsisten."
    assert all(day["ai_insight"] is None for day in data["forecasts"])


def test_default_date_is_today_and_today_is_not_used_as_history():
    fake = FakeCafe()
    with TestClient(make_app(fake)) as c:
        d = c.get("/api/v1/forecast/busy-hours", params={"weeks": 3}).json()["data"]
        assert d["target_date"] == TODAY.isoformat()
        assert TODAY.isoformat() not in d["data_quality"]["history_dates"]


def test_transactions_source_matches_hourly_source():
    saturday = next_weekday(5)
    with TestClient(make_app(FakeCafe())) as c:
        a = c.get("/api/v1/forecast/busy-hours", params={"date": saturday.isoformat(), "weeks": 4}).json()["data"]
        fake2 = FakeCafe()
    with TestClient(make_app(fake2)) as c:
        b = c.get("/api/v1/forecast/busy-hours",
                  params={"date": saturday.isoformat(), "weeks": 4, "source": "transactions"}).json()["data"]
    assert fake2.tx_calls == 4 and fake2.hourly_calls == 0
    assert [h["expected"]["transactions"] for h in a["hours"]] == [h["expected"]["transactions"] for h in b["hours"]]
    assert a["peak"]["hour"] == b["peak"]["hour"]


def test_week_endpoint_fetches_each_day_once():
    fake = FakeCafe()
    with TestClient(make_app(fake)) as c:
        r = c.get("/api/v1/forecast/week", params={"days": 7, "weeks": 4})
        assert r.status_code == 200, r.text
        data = r.json()["data"]
        assert len(data["forecasts"]) == 7 and data["skipped"] == []
        assert fake.hourly_calls == 28        # 7 hari x 4 minggu, tanpa pengambilan ganda
        sat = next(f for f in data["forecasts"] if f["weekday"] == "Sabtu")
        wed = next(f for f in data["forecasts"] if f["weekday"] == "Rabu")
        assert sat["peak"]["hour"] in (19, 20) and wed["peak"]["hour"] in (12, 13)


def test_week_endpoint_supports_30_days_and_rejects_more():
    with TestClient(make_app(FakeCafe())) as c:
        maximum = c.get("/api/v1/forecast/week", params={"days": 30, "weeks": 4})
        over_limit = c.get("/api/v1/forecast/week", params={"days": 31})

    assert maximum.status_code == 200, maximum.text
    assert maximum.json()["data"]["days"] == 30
    assert over_limit.status_code == 400


def test_relogin_when_token_expired():
    fake = FakeCafe(expire_first_token=True)
    with TestClient(make_app(fake)) as c:
        assert c.get("/api/v1/forecast/busy-hours", params={"weeks": 2}).status_code == 200
    assert fake.logins == 2


def test_error_responses_follow_cafe_convention():
    with TestClient(make_app(FakeCafe(), promo_api_key="rahasia")) as c:
        h = {"X-API-Key": "rahasia"}
        r = c.get("/api/v1/forecast/busy-hours")
        assert r.status_code == 401 and r.json()["status"] == "fail"
        assert c.get("/api/v1/forecast/busy-hours", headers=h, params={"weeks": 99}).status_code == 400
        assert c.get("/api/v1/forecast/busy-hours", headers=h, params={"date": "bukan-tanggal"}).status_code == 400
        far = (TODAY + timedelta(days=400)).isoformat()
        r = c.get("/api/v1/forecast/busy-hours", headers=h, params={"date": far})
        assert r.status_code == 400 and "30 hari" in r.json()["message"]
        assert c.get("/health").status_code == 200


def test_no_history_returns_422_fail():
    with TestClient(make_app(FakeCafe(empty=True))) as c:
        r = c.get("/api/v1/forecast/busy-hours")
        assert r.status_code == 422 and r.json()["status"] == "fail"


def test_missing_credentials_is_reported_as_error():
    settings = Settings()
    http = httpx.AsyncClient(transport=httpx.MockTransport(FakeCafe().handler), base_url="https://cafe.test/api/v1/")
    with TestClient(create_app(CafeClient(settings, http), settings)) as c:
        r = c.get("/api/v1/forecast/busy-hours")
        assert r.status_code == 500 and r.json()["status"] == "error"
