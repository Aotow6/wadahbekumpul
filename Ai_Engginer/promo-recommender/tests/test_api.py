import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo

import httpx
from fastapi.testclient import TestClient

from app.client import CafeClient
from app.config import Settings
from app.main import create_app
from app.sales import parse_items_summary

TODAY = datetime.now(ZoneInfo("Asia/Makassar")).date().isoformat()

MENUS = [
    {"id": 1, "name": "Kopi Susu", "category": "Kopi", "price": 18000, "hpp": 6000},
    {"id": 2, "name": "Americano", "category": "Kopi", "price": 15000, "hpp": 3000},
    {"id": 3, "name": "Matcha Latte", "category": "Non-Kopi", "price": 28000, "hpp": 10000},
    {"id": 4, "name": "Roti Bakar", "category": "Snack", "price": 20000, "hpp": 19000},
    {"id": 5, "name": "Es Teh", "category": "Non-Kopi", "price": 8000, "hpp": None},
]
TXS = [
    {"id": "101", "status": "SELESAI", "occurred_at": f"{TODAY}T02:00:00Z",
     "items_summary": "5× Kopi Susu, 3× Americano"},
    {"id": "102", "status": "SELESAI", "occurred_at": f"{TODAY}T03:00:00Z",
     "items_summary": "4× Kopi Susu, 1× Matcha Latte, 2× Es Teh"},
]
DETAIL = {
    "101": [(1, 5, 18000), (2, 3, 15000)],
    "102": [(1, 4, 18000), (3, 1, 28000), (5, 2, 8000)],
}


class FakeCafe:
    """Meniru API kafe: login, menus, transactions, transactions/{id}."""

    def __init__(self, expire_first_token=False):
        self.logins = 0
        self.detail_calls = 0
        self.expire_first_token = expire_first_token

    def handler(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        assert path.startswith("/api/v1/"), path
        path = path.removeprefix("/api/v1")
        ok = lambda data: httpx.Response(200, json={"status": "success", "data": data})
        if path == "/auth/admin-login":
            self.logins += 1
            return ok({"token": f"tok{self.logins}"})
        if self.expire_first_token and request.headers["authorization"] == "Bearer tok1":
            return httpx.Response(401, json={"status": "fail", "message": "Token kedaluwarsa"})
        if path == "/menus":
            return ok(MENUS)
        if path == "/transactions":
            assert request.url.params["status"] == "SELESAI"
            return ok(TXS if request.url.params["date"] == TODAY else [])
        if path.startswith("/transactions/"):
            self.detail_calls += 1
            tx_id = path.rsplit("/", 1)[1]
            return ok({"id": tx_id, "items": [
                {"menu_id": m, "qty": q, "unit_price": p} for m, q, p in DETAIL[tx_id]]})
        return httpx.Response(404, json={"status": "fail", "message": "tidak ditemukan"})


def make_app(fake: FakeCafe, **overrides):
    settings = Settings(cafe_admin_id=1, cafe_admin_pin="1234", **overrides)
    http = httpx.AsyncClient(transport=httpx.MockTransport(fake.handler),
                             base_url="https://cafe.test/api/v1/")
    return create_app(CafeClient(settings, http), settings)


def test_recommendations_end_to_end_and_cache():
    fake = FakeCafe()
    with TestClient(make_app(fake)) as c:
        r = c.get("/api/v1/promos/recommendations", params={"days": 3, "top_n": 3})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "success"
        data = body["data"]
        assert [x["menu_id"] for x in data["recommendations"]] == [3, 5, 2]
        assert [x["menu_id"] for x in data["skipped"]] == [4]
        assert fake.logins == 1 and fake.detail_calls == 2

        c.get("/api/v1/promos/recommendations", params={"days": 3})
        assert fake.detail_calls == 2          # detail transaksi di-cache


def test_supported_history_days_query_is_accepted():
    with TestClient(make_app(FakeCafe())) as c:
        response = c.get("/api/v1/promos/recommendations", params={"days": 14})

    assert response.status_code == 200, response.text


def test_summary_source_matches_detail_ranking():
    with TestClient(make_app(FakeCafe())) as c:
        r = c.get("/api/v1/promos/sales-ranking", params={"days": 3, "source": "summary"})
        rows = r.json()["data"]["ranking"]
        assert [x["menu_id"] for x in rows] == [4, 3, 5, 2, 1]
        assert rows[-1]["units_sold"] == 9


def test_relogin_when_token_expired():
    fake = FakeCafe(expire_first_token=True)
    with TestClient(make_app(fake)) as c:
        assert c.get("/api/v1/promos/sales-ranking", params={"days": 1}).status_code == 200
    assert fake.logins == 2


def test_api_key_and_validation_errors():
    with TestClient(make_app(FakeCafe(), promo_api_key="rahasia")) as c:
        page = c.get("/")
        assert page.status_code == 200 and "Promo Studio" in page.text
        r = c.get("/api/v1/promos/recommendations")
        assert r.status_code == 401 and r.json()["status"] == "fail"
        ok = c.get("/api/v1/promos/recommendations", headers={"X-API-Key": "rahasia"}, params={"days": 2})
        assert ok.status_code == 200
        bad = c.get("/api/v1/promos/recommendations", headers={"X-API-Key": "rahasia"}, params={"days": 999})
        assert bad.status_code == 400 and bad.json()["status"] == "fail"
        assert c.get("/health").status_code == 200


def test_missing_credentials_is_reported_as_error():
    settings = Settings()  # tanpa kredensial admin
    http = httpx.AsyncClient(transport=httpx.MockTransport(FakeCafe().handler), base_url="https://cafe.test/api/v1/")
    with TestClient(create_app(CafeClient(settings, http), settings)) as c:
        r = c.get("/api/v1/promos/recommendations")
        assert r.status_code == 500 and r.json()["status"] == "error"


def test_parse_items_summary():
    assert parse_items_summary("2× Kopi Susu (Shot), 1× Americano") == [
        (2, "Kopi Susu (Shot)"), (1, "Americano")]
    assert parse_items_summary("1× Nasi, Ayam Goreng, 3× Es Teh") == [(1, "Nasi, Ayam Goreng"), (3, "Es Teh")]
    assert parse_items_summary(None) == []
