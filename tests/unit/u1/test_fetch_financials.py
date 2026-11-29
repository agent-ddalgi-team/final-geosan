"""재무 조회 명령은 기존 DB를 읽고 공식 API 응답에서 확인된 결과만 저장한다."""

import json
import sqlite3
from contextlib import closing
from datetime import date
from io import BytesIO
from zipfile import ZipFile

from typer.testing import CliRunner

from geosan.commands import fetch_financials as finance
from geosan.commands.app import app


def test_fetch_financials_with_local_db_and_three_services(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    db = tmp_path / "existing.db"
    monkeypatch.setenv("GEOSAN_DB_PATH", str(db))
    for key in finance.KEYS:
        monkeypatch.delenv(key, raising=False)
    (tmp_path / ".env").write_text("\n".join(f"{key}=test-value" for key in finance.KEYS))
    with closing(sqlite3.connect(db)) as conn:
        conn.executescript("""
            CREATE TABLE opp_customer (
                customer_id, name, address, biz_number, is_virtual, security_grade
            );
            CREATE TABLE opp_opportunity (customer_id, is_virtual, purpose);
            INSERT INTO opp_customer VALUES
                ('local-1', '(주)견본', '가상시 동일로 1', '1234567890', 0, 'PUBLIC'),
                ('local-2', '견본', '가상시 다른로 2', NULL, 0, 'PUBLIC'),
                ('private', '비공개', '가상시 비공개로 3', NULL, 0, 'INTERNAL');
            INSERT INTO opp_opportunity VALUES
                ('local-1', 0, 'NEW_PROPOSAL'), ('local-2', 0, 'NEW_PROPOSAL'),
                ('private', 0, 'NEW_PROPOSAL');
        """)
    before = db.read_bytes()
    year = date.today().year - 1
    corp = {"corpNm": "견본", "bzno": "1234567890", "crno": "1234567890123"}
    fsc_row = {
        "crno": corp["crno"],
        "bizYear": str(year - 1),
        "curCd": "KRW",
        "fnclDcd": "120",
        "enpSaleAmt": "100000",
        "enpBzopPft": "-400",
        "enpCrtmNpf": "0",
        "enpTastAmt": "300000",
        "enpTdbtAmt": "70000",
    }
    profile = {
        "status": "000",
        "corp_name": "견본",
        "bizr_no": "1234567890",
        "jurir_no": corp["crno"],
        "adres": "가상시 동일로 1",
    }
    dart_row = {
        "fs_div": "OFS",
        "currency": "KRW",
        "rcept_no": "20260401000661",
        "sj_div": "IS",
        "account_nm": "매출액",
        "thstrm_amount": "120,000",
    }

    def fsc_response(rows):
        return {
            "response": {
                "header": {"resultCode": "00"},
                "body": {"totalCount": len(rows), "items": {"item": rows}},
            }
        }

    calls = set()

    def request(url, params):
        assert "비공개" not in params.values()
        calls.add(url)
        if url == finance.FSC + finance.FSC_BASIC:
            data = fsc_response([corp])
        elif url == finance.FSC + finance.FSC_FINANCE:
            data = fsc_response([fsc_row] if params["bizYear"] == year - 1 else [])
        elif url.endswith("corpCode.xml"):
            buffer = BytesIO()
            with ZipFile(buffer, "w") as archive:
                archive.writestr(
                    "CORPCODE.xml",
                    """<result><list><corp_name>견본</corp_name>
                    <corp_code>12345678</corp_code></list></result>""",
                )
            return buffer.getvalue()
        elif url.endswith("company.json"):
            data = profile
        else:
            assert url.endswith("fnlttSinglAcnt.json")
            assert params["reprt_code"] == "11011"
            data = (
                {"status": "000", "list": [dart_row]}
                if params["bsns_year"] == year
                else {
                    "status": "013",
                }
            )
        return json.dumps(data).encode()

    monkeypatch.setattr(finance, "_request", request)
    result = CliRunner().invoke(app, ["fetch-financials"])
    assert result.exit_code == 0, result.output
    assert "조회 2곳 · 확인 1곳 · 미확인 1곳 · 오류 0곳" in result.output
    assert len(calls) == 5
    assert before == db.read_bytes()
    path = tmp_path / "existing.annual-revenue.json"
    rows = json.loads(path.read_text(encoding="utf-8"))
    assert set(rows) == {"local-1"}
    assert rows["local-1"]["annualRevenue"]["amountKrw"] == "120000"
    assert rows["local-1"]["annualRevenue"]["fiscalYear"] == year
    metrics = rows["local-1"]["financialMetrics"]
    assert set(metrics) == {"operatingProfit", "netIncome", "totalAssets", "totalLiabilities"}
    assert metrics["netIncome"]["amountKrw"] == "0"

    def unavailable(_url, _params):
        raise finance.FinanceError("연결 실패")

    monkeypatch.setattr(finance, "_request", unavailable)
    failed = CliRunner().invoke(app, ["fetch-financials"])
    assert failed.exit_code == 2
    assert "오류 2곳" in failed.output
    assert json.loads(path.read_text(encoding="utf-8")) == rows
