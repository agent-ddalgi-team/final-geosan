"""#1025 예상 거래 금액과 영업 실적 숫자(계약 C1). PM 결정 2026-11-30.

`GET·POST /opportunities/{oppId}/deal-estimates`, `DELETE …/{estimateId}`, `GET /deal-numbers`.
가상 회사 4곳·실제 임시 DB(SQLite)·실제 API로 확인한다. 외부 호출 없음. 금액은 모두 가상이다.
담당자 키는 예시 설정의 역할 이름이다(영업 담당 park-lee, 검수 담당 kim-gwajang, 보기 전용 viewer).
"""

from __future__ import annotations

import sqlite3
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from alembic import command
from sqlalchemy import func, select

from geosan.api.routes import deal_estimates as route
from geosan.config.errors import RunFailedError
from geosan.config.models import AppSetting
from geosan.evaluation.models import EvaluationRun
from geosan.evidence.transfer import TransferLog
from geosan.records.models import (
    DEAL_AMOUNT_MAX_MANWON,
    DEAL_BASIS_NOTE_MAX_LENGTH,
    DEAL_UNIT_PRICE_MAX_WON,
    DealEstimate,
)
from geosan.storage.migrate import alembic_config, current_revisions, downgrade, upgrade_to_head
from geosan.storage.session import session_scope
from tests.unit.u1 import test_sales_questions as questions
from tests.unit.u7 import test_dashboard as support

dashboard_env = support.dashboard_env
record = support.record
contact = questions.contact

SALES = {"X-Staff-Key": "park-lee"}
TECH = {"X-Staff-Key": "kim-gwajang"}
VIEWER = {"X-Staff-Key": "viewer"}
START = datetime(2026, 10, 25, 3, 0, tzinfo=UTC)  # 한국 시각 10/25 12:00
BEFORE = "rec_023"
HEAD = "rec_024"
RIGHT_PERSON = ("WHO_TALKED", "RIGHT_PERSON")
OUTSOURCED = ("PLATING_NOW", "OUTSOURCED")
FULL = {
    "revenueManwon": 8000,
    "costManwon": 6400,
    "unitPriceWon": 1200,
    "unitPriceUnit": "KG",
    "basisNote": "  월 5.5톤 · 아연도금  ",
}


@pytest.fixture
def deal_env(dashboard_env, monkeypatch):
    """가상 회사 4곳. 이 창구의 시각은 부를 때마다 1초씩 가는 고정 시계다(적은 순서를 분명히)."""
    ticks = iter(START + timedelta(seconds=step) for step in range(10_000))
    monkeypatch.setattr(route, "utcnow", lambda: next(ticks))
    client, opp_ids = dashboard_env
    return client, opp_ids


def url(opp_id, estimate_id=None):
    base = f"/api/v1/opportunities/{opp_id}/deal-estimates"
    return base if estimate_id is None else f"{base}/{estimate_id}"


def read(client, opp_id, headers=None):
    response = client.get(url(opp_id), headers=headers or {})
    assert response.status_code == 200, response.text
    return response.json()["data"]


def write(client, opp_id, body, headers=SALES):
    return client.post(url(opp_id), json=body, headers=headers)


def written(client, opp_id, body, headers=SALES):
    response = write(client, opp_id, body, headers)
    assert response.status_code == 200, response.text
    return response.json()["data"]


def numbers(client, **params):
    response = client.get("/api/v1/deal-numbers", params=params)
    assert response.status_code == 200, response.text
    return response.json()["data"]


def demand_confirmed(client, opp_id, day="2026-10-20"):
    """연결 → '외주 줌'을 들어 '수요 확인' 단계로 올린다(그 날짜가 새 영업기회가 된 날)."""
    record(client, opp_id, contact(attemptedAt="2026-10-18", answers=[RIGHT_PERSON]))
    record(client, opp_id, contact(attemptedAt=day, answers=[OUTSOURCED]))


def sample_of(count):
    with session_scope() as session:
        session.get(AppSetting, "salesAnalysis").value = {
            "minSampleForRatio": count,
            "closedWindowDays": 365,
        }


def rows():
    with session_scope() as session:
        found = session.scalars(select(DealEstimate).order_by(DealEstimate.created_at))
        return [(row.revenue_manwon, row.cost_manwon, row.deleted_by) for row in found]


def counts():
    with session_scope() as session:
        return (
            session.scalar(select(func.count()).select_from(EvaluationRun)),
            session.scalar(select(func.count()).select_from(TransferLog)),
        )


# ---------------------------------------------------------------------------
# 적기 · 읽기
# ---------------------------------------------------------------------------


def test_nothing_written_reads_as_empty(deal_env):
    """Given 금액을 적은 적 없는 회사 / When 읽음 / Then 지금 값·지난 값이 없고 기대값도 없다."""
    client, (first, *_rest) = deal_env
    assert read(client, first) == {
        "current": None,
        "history": [],
        "stage": {"status": None, "salesStep": None, "winRate": None},
        "expected": None,
        "inPipeline": False,
    }


def test_writing_saves_one_line_and_program_only_subtracts(deal_env):
    """Given 매출 8,000만·원가 6,400만·단가 kg당 1,200원 / When 저장
    / Then 이익 1,600만·이익률 20%가 붙고 기준 메모는 앞뒤 빈칸이 지워진다.
    다시 평가하지 않고 밖으로 보내지 않고 활동 이력에도 없다."""
    client, (first, *_rest) = deal_env
    before = counts()
    activity = client.get(f"/api/v1/opportunities/{first}/activity").json()["data"]
    data = written(client, first, FULL)
    current = data["current"]
    assert current["estimateId"].startswith("deal-")
    assert {key: current[key] for key in current if key not in ("estimateId", "createdAt")} == {
        "revenueManwon": 8000,
        "costManwon": 6400,
        "profitManwon": 1600,
        "marginPercent": 20,
        "unitPriceWon": 1200,
        "unitPriceUnit": "KG",
        "basisNote": "월 5.5톤 · 아연도금",
        "staffKey": "park-lee",
        "staffName": "영업 담당",
    }
    assert data["history"] == []
    assert read(client, first) == data
    assert counts() == before
    assert client.get(f"/api/v1/opportunities/{first}/activity").json()["data"] == activity
    # 상세·목록 응답에는 금액이 실리지 않는다(새 경로로만 읽는다).
    detail = client.get(f"/api/v1/opportunities/{first}").text
    assert "revenueManwon" not in detail and "dealEstimate" not in detail


def test_only_revenue_is_required_and_profit_is_not_guessed(deal_env):
    """Given 매출만 적음 / Then 원가·단가·메모는 비고 이익·이익률은 계산하지 않는다."""
    client, (first, *_rest) = deal_env
    current = written(client, first, {"revenueManwon": 5000})["current"]
    assert (current["costManwon"], current["profitManwon"], current["marginPercent"]) == (
        None,
        None,
        None,
    )
    assert (current["unitPriceWon"], current["unitPriceUnit"], current["basisNote"]) == (
        None,
        None,
        None,
    )


def test_changing_adds_a_line_and_keeps_the_old_one(deal_env):
    """Given 6,000만(원가 4,900만)으로 적어 둠 / When 8,000만으로 고침 / Then 새 줄이 지금 값이고
    앞의 줄은 지난 값으로 남는다(원가·단가가 그때마다 달라지는 것을 날짜와 함께 남긴다)."""
    client, (first, *_rest) = deal_env
    old = written(client, first, {"revenueManwon": 6000, "costManwon": 4900})["current"]
    data = written(client, first, FULL, headers=TECH)
    assert (data["current"]["revenueManwon"], data["current"]["staffKey"]) == (8000, "kim-gwajang")
    assert data["history"] == [old]
    assert (old["profitManwon"], old["marginPercent"]) == (1100, 18)  # 18.33… → 18
    assert rows() == [(6000, 4900, None), (8000, 6400, None)]


def test_margin_rounds_half_up_and_a_loss_stays_a_loss(deal_env):
    """Given 매출 200·원가 199(0.5%) / Then 이익률 1. 원가가 매출보다 크면 이익은 음수 그대로다."""
    client, (first, *_rest) = deal_env
    half = written(client, first, {"revenueManwon": 200, "costManwon": 199})["current"]
    assert (half["profitManwon"], half["marginPercent"]) == (1, 1)
    loss = written(client, first, {"revenueManwon": 1000, "costManwon": 1250})["current"]
    assert (loss["profitManwon"], loss["marginPercent"]) == (-250, -25)
    free = written(client, first, {"revenueManwon": 1000, "costManwon": 0})["current"]
    assert (free["profitManwon"], free["marginPercent"]) == (1000, 100)
    # 음수의 0.5도 기대값과 같은 방향으로 올린다: 매출 8·원가 11 = −37.5% → −38.
    half_loss = written(client, first, {"revenueManwon": 8, "costManwon": 11})["current"]
    assert (half_loss["profitManwon"], half_loss["marginPercent"]) == (-3, -38)


@pytest.mark.parametrize(
    "body,path",
    [
        ({"revenueManwon": 0}, "revenueManwon"),
        ({"revenueManwon": -5}, "revenueManwon"),
        ({"revenueManwon": DEAL_AMOUNT_MAX_MANWON + 1}, "revenueManwon"),
        ({"revenueManwon": 100, "costManwon": -1}, "costManwon"),
        ({"revenueManwon": 100, "costManwon": DEAL_AMOUNT_MAX_MANWON + 1}, "costManwon"),
        ({"revenueManwon": 100, "unitPriceWon": 0, "unitPriceUnit": "KG"}, "unitPriceWon"),
        (
            {
                "revenueManwon": 100,
                "unitPriceWon": DEAL_UNIT_PRICE_MAX_WON + 1,
                "unitPriceUnit": "KG",
            },
            "unitPriceWon",
        ),
        ({"revenueManwon": 100, "unitPriceWon": 1200}, "unitPriceUnit"),
        ({"revenueManwon": 100, "unitPriceUnit": "KG"}, "unitPriceWon"),
        (
            {"revenueManwon": 100, "basisNote": "가" * (DEAL_BASIS_NOTE_MAX_LENGTH + 1)},
            "basisNote",
        ),
        ({"revenueManwon": 100, "basisNote": "문의 000-0000-0000"}, "basisNote"),
        ({"revenueManwon": 100, "basisNote": "문의 someone@example.com"}, "basisNote"),
    ],
)
def test_bad_values_are_rejected_and_nothing_is_saved(deal_env, body, path):
    """Given 범위 밖 금액·단위 없는 단가·긴 메모·연락처가 든 메모 / When 저장
    / Then 400과 칸 이름이 오고 저장하지 않는다."""
    client, (first, *_rest) = deal_env
    response = write(client, first, body)
    assert response.status_code == 400, response.text
    assert path in [field["path"] for field in response.json()["error"]["fields"]]
    assert rows() == []


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"revenueManwon": "8000"},
        {"revenueManwon": 80.5},
        {"revenueManwon": 100, "unitPriceWon": 10, "unitPriceUnit": "TON"},
        {"revenueManwon": 100, "quotePrice": 1},
    ],
)
def test_wrong_shapes_are_rejected(deal_env, body):
    """Given 매출 없음·글자·소수·모르는 단위·모르는 칸 / When 저장 / Then 받지 않는다."""
    client, (first, *_rest) = deal_env
    assert write(client, first, body).status_code in (400, 422)
    assert rows() == []


def test_longest_note_and_edge_amounts_are_accepted(deal_env):
    """Given 60자 메모·가장 큰 금액·가장 작은 금액 / Then 저장된다(경계는 받는다)."""
    client, (first, *_rest) = deal_env
    note = "가" * DEAL_BASIS_NOTE_MAX_LENGTH
    top = written(
        client,
        first,
        {
            "revenueManwon": DEAL_AMOUNT_MAX_MANWON,
            "costManwon": DEAL_AMOUNT_MAX_MANWON,
            "unitPriceWon": DEAL_UNIT_PRICE_MAX_WON,
            "unitPriceUnit": "LOT",
            "basisNote": note,
        },
    )["current"]
    assert (top["profitManwon"], top["marginPercent"], top["basisNote"]) == (0, 0, note)
    low = written(client, first, {"revenueManwon": 1, "basisNote": "   "})["current"]
    assert (low["revenueManwon"], low["basisNote"]) == (1, None)


def test_viewer_reads_but_cannot_write_or_delete(deal_env):
    """Given 보기 전용·담당자 키 없음 / Then 읽기는 되고 적기·지우기는 403이다."""
    client, (first, *_rest) = deal_env
    estimate_id = written(client, first, FULL)["current"]["estimateId"]
    assert read(client, first, VIEWER)["current"]["revenueManwon"] == 8000
    assert read(client, first)["current"]["revenueManwon"] == 8000
    for headers in (VIEWER, {}):
        assert write(client, first, FULL, headers=headers).status_code == 403
        assert client.delete(url(first, estimate_id), headers=headers).status_code == 403
    assert rows() == [(8000, 6400, None)]


def test_unknown_company_is_not_found(deal_env):
    """Given 없는 기회 번호 / Then 읽기·적기 모두 404이고 아무것도 저장하지 않는다."""
    client, _ids = deal_env
    assert client.get(url("opp-none")).status_code == 404
    assert write(client, "opp-none", FULL).status_code == 404
    assert rows() == []


# ---------------------------------------------------------------------------
# 지우기
# ---------------------------------------------------------------------------


def test_deleting_the_current_line_brings_back_the_one_before(deal_env):
    """Given 6,000만 → 80,000만(잘못 적음) / When 잘못 적은 줄을 지움 / Then 6,000만이 다시 지금
    값이고, 지운 줄은 화면에서 사라지되 행은 남아 지운 사람이 적힌다."""
    client, (first, *_rest) = deal_env
    old = written(client, first, {"revenueManwon": 6000})["current"]
    wrong = written(client, first, {"revenueManwon": 80000})["current"]
    response = client.delete(url(first, wrong["estimateId"]), headers=TECH)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert (data["current"], data["history"]) == (old, [])
    assert read(client, first) == data
    assert rows() == [(6000, None, None), (80000, None, "kim-gwajang")]


def test_deleting_twice_or_through_another_company_is_not_found(deal_env):
    """Given 이미 지운 줄·없는 번호·다른 회사 주소로 온 번호 / Then 404이고 값은 그대로다."""
    client, (first, second, *_rest) = deal_env
    estimate_id = written(client, first, FULL)["current"]["estimateId"]
    assert client.delete(url(second, estimate_id), headers=SALES).status_code == 404
    assert client.delete(url(first, "deal-none"), headers=SALES).status_code == 404
    assert read(client, first)["current"]["estimateId"] == estimate_id
    assert client.delete(url(first, estimate_id), headers=SALES).status_code == 200
    assert client.delete(url(first, estimate_id), headers=SALES).status_code == 404
    assert read(client, first)["current"] is None


# ---------------------------------------------------------------------------
# 지금 단계의 성사율과 기대값
# ---------------------------------------------------------------------------


def test_expected_amount_follows_the_win_rate_of_the_current_step(deal_env):
    """Given 수요 확인까지 갔던 회사 2곳 가운데 1곳 성사(표본 기준 2), 지금 수요 확인인 회사에
    매출 8,000만·원가 6,400만 / Then 성사율 2곳 중 1곳(0.5), 기대 매출 4,000만·기대 이익 800만."""
    client, (first, second, third, _fourth) = deal_env
    sample_of(2)
    demand_confirmed(client, second)
    record(client, second, {"status": "WON"})
    demand_confirmed(client, third)
    record(client, third, {"status": "LOST", "lostReasonCode": "PRICE"})
    demand_confirmed(client, first)
    data = written(client, first, FULL)
    assert data["stage"] == {
        "status": "IN_PROGRESS",
        "salesStep": "DEMAND_CONFIRMED",
        "winRate": {"won": 1, "closed": 2, "ratio": 0.5},
    }
    assert data["expected"] == {"revenueManwon": 4000, "profitManwon": 800}
    assert data["inPipeline"] is True
    # 원가를 안 적으면 기대 이익은 내지 않는다.
    only_revenue = written(client, first, {"revenueManwon": 3001})
    assert only_revenue["expected"] == {"revenueManwon": 1501, "profitManwon": None}


def test_small_sample_gives_counts_but_no_expected_amount(deal_env):
    """Given 표본 기준 10(예시 설정), 결과가 난 회사 1곳 / Then 건수만 주고 비율·기대값은 없다."""
    client, (first, second, *_rest) = deal_env
    demand_confirmed(client, second)
    record(client, second, {"status": "WON"})
    demand_confirmed(client, first)
    data = written(client, first, FULL)
    assert data["stage"]["winRate"] == {"won": 1, "closed": 1, "ratio": None}
    assert data["expected"] is None
    assert data["inPipeline"] is True


def test_finished_and_untouched_companies_have_no_step_or_expected_amount(deal_env):
    """Given 성사로 끝난 회사와 아직 접촉 전인 회사 / Then 금액은 남기되 단계·기대값은 없고
    영업 분석 합계(진행 중)에도 들지 않는다."""
    client, (first, second, *_rest) = deal_env
    sample_of(1)
    demand_confirmed(client, second)
    record(client, second, {"status": "WON"})
    won = written(client, second, FULL)
    assert won["stage"] == {"status": "WON", "salesStep": None, "winRate": None}
    assert (won["expected"], won["inPipeline"]) == (None, False)
    untouched = written(client, first, FULL)
    assert untouched["stage"] == {"status": None, "salesStep": None, "winRate": None}
    assert (untouched["expected"], untouched["inPipeline"]) == (None, False)


# ---------------------------------------------------------------------------
# GET /deal-numbers
# ---------------------------------------------------------------------------


def test_numbers_without_records_are_all_zero(deal_env):
    """Given 기록이 없음 / Then 숫자는 0이고 기준 칸은 설정 값 그대로다."""
    client, _ids = deal_env
    data = numbers(client)
    assert data["basis"] == {
        "opportunityStep": "DEMAND_CONFIRMED",
        "minSampleForRatio": 10,
        "closedWindowDays": 365,
        "periodFrom": None,
        "periodTo": None,
    }
    assert data["newOpportunities"]["thisMonth"] == 0
    assert [row["month"] for row in data["newOpportunities"]["monthly"]] == [
        "2026-05",
        "2026-06",
        "2026-07",
        "2026-08",
        "2026-09",
        "2026-10",
    ]
    assert data["pipeline"]["bySalesStep"] == []
    assert data["estimates"] == []


def test_numbers_count_new_opportunities_and_sum_what_staff_wrote(deal_env):
    """Given 10월에 수요 확인이 된 회사 3곳(성사 1·거절 1·진행 중 1), 연결만 된 회사 1곳,
    진행 중 2곳 가운데 1곳에만 금액 / Then 새 영업기회 3건, 진행 중 2곳·금액 1곳,
    수요 확인 성사율 3곳 중 1곳은 표본 기준(2)을 넘어 기대값이 나온다."""
    client, (first, second, third, fourth) = deal_env
    sample_of(2)
    demand_confirmed(client, second, day="2026-10-05")
    record(client, second, {"status": "WON"})
    demand_confirmed(client, third, day="2026-10-06")
    record(client, third, {"status": "LOST", "lostReasonCode": "PRICE"})
    demand_confirmed(client, first, day="2026-10-20")
    record(client, fourth, contact(attemptedAt="2026-10-21", answers=[RIGHT_PERSON]))
    written(client, first, {"revenueManwon": 9000, "costManwon": 6000})
    written(client, second, {"revenueManwon": 3000, "costManwon": 2500})
    data = numbers(client, **{"from": "2026-10-10", "to": "2026-10-25"})
    new = data["newOpportunities"]
    assert (new["thisMonth"], new["lastMonth"]) == (3, 0)
    # 기간 10/10~10/25에는 1건, 바로 앞 같은 길이(9/24~10/9)에는 2건.
    assert (new["inPeriod"], new["previousPeriod"]) == (1, 2)
    assert (data["basis"]["periodFrom"], data["basis"]["periodTo"]) == ("2026-10-10", "2026-10-25")
    pipeline = data["pipeline"]
    assert (pipeline["companyCount"], pipeline["filledCount"]) == (2, 1)
    assert (pipeline["revenueManwon"], pipeline["profitManwon"]) == (9000, 3000)
    assert pipeline["profitFilledCount"] == 1
    by_step = {row["step"]: row for row in pipeline["bySalesStep"]}
    assert list(by_step) == ["REACHED", "DEMAND_CONFIRMED"]
    demand = by_step["DEMAND_CONFIRMED"]
    assert demand["winRate"] == {"won": 1, "closed": 2, "ratio": 0.5}
    assert (demand["expectedRevenueManwon"], demand["expectedProfitManwon"]) == (4500, 1500)
    assert (by_step["REACHED"]["companyCount"], by_step["REACHED"]["filledCount"]) == (1, 0)
    assert (pipeline["expectedRevenueManwon"], pipeline["expectedProfitManwon"]) == (4500, 1500)
    assert [ref["oppId"] for ref in pipeline["missing"]] == [fourth]
    assert data["won"] == {
        "companyCount": 1,
        "filledCount": 1,
        "revenueManwon": 3000,
        "profitManwon": 500,
    }
    assert data["onHold"] == {"companyCount": 0, "filledCount": 0, "revenueManwon": 0}
    assert sorted((row["oppId"], row["revenueManwon"]) for row in data["estimates"]) == sorted(
        [(first, 9000), (second, 3000)]
    )
    # 한 회사 상세가 보이는 성사율·기대값은 합계 표의 그 단계와 같다.
    stage = read(client, first)
    assert stage["stage"]["winRate"] == demand["winRate"]
    assert stage["expected"] == {"revenueManwon": 4500, "profitManwon": 1500}


def test_numbers_use_the_latest_live_line_of_each_company(deal_env):
    """Given 한 회사에 6,000만 → 8,000만 → (8,000만 줄을 지움) / Then 합계는 6,000만으로 센다."""
    client, (first, *_rest) = deal_env
    demand_confirmed(client, first)
    written(client, first, {"revenueManwon": 6000})
    latest = written(client, first, {"revenueManwon": 8000})["current"]
    assert numbers(client)["pipeline"]["revenueManwon"] == 8000
    client.delete(url(first, latest["estimateId"]), headers=SALES)
    data = numbers(client)
    assert data["pipeline"]["revenueManwon"] == 6000
    assert data["estimates"] == [{"oppId": first, "revenueManwon": 6000}]


def test_amount_is_counted_even_when_its_row_has_no_dataset_name(deal_env):
    """Given 금액 행의 묶음 이름 칸이 빈 회사(옛 자료처럼) / Then 합계에서 조용히 빠지지 않는다.
    회사를 고르는 기준(기회의 가상 여부)과 같은 기준으로 금액을 고르기 때문이다."""
    client, (first, *_rest) = deal_env
    demand_confirmed(client, first)
    written(client, first, {"revenueManwon": 7000})
    with session_scope() as session:
        for row in session.scalars(select(DealEstimate)):
            row.dataset_kind = None
    data = numbers(client)
    assert (data["pipeline"]["filledCount"], data["pipeline"]["revenueManwon"]) == (1, 7000)
    assert data["pipeline"]["missing"] == []
    assert data["estimates"] == [{"oppId": first, "revenueManwon": 7000}]


def test_failed_rate_calculation_stops_the_write_before_saving(deal_env, monkeypatch):
    """Given 영업 분석표 기준 설정을 읽지 못하는 환경, 영업 기록이 있는 회사 / When 금액을 적음
    / Then 성사율을 계산할 수 없어 오류로 알리고 금액은 저장하지 않는다(반만 된 상태를 남기지 않음).
    영업 기록이 없는 회사는 성사율이 필요 없어 그대로 저장된다.
    (DB에 그 설정 줄이 없으면 예시 파일 값으로 채워지므로, 여기서는 읽는 자리를 막아 본다.)"""
    client, (first, second, *_rest) = deal_env
    demand_confirmed(client, first)

    def no_settings(_session):
        raise RunFailedError("영업 분석표 기준(salesAnalysis)이 설정에 없습니다.")

    monkeypatch.setattr(route, "_settings", no_settings)
    response = write(client, first, FULL)
    assert response.status_code >= 500, response.text
    assert "salesAnalysis" in response.json()["error"]["message"]
    assert rows() == []
    assert client.get(url(first)).status_code == response.status_code
    assert written(client, second, {"revenueManwon": 100})["current"]["revenueManwon"] == 100


def test_numbers_reject_a_bad_period(deal_env):
    """Given 시작일이 끝일보다 뒤이거나 날짜 모양이 아님 / Then 400이다."""
    client, _ids = deal_env
    backwards = client.get(
        "/api/v1/deal-numbers", params={"from": "2026-10-25", "to": "2026-10-01"}
    )
    assert backwards.status_code == 400
    assert client.get("/api/v1/deal-numbers", params={"from": "10월"}).status_code == 400


def test_numbers_are_readable_by_a_viewer(deal_env):
    """Given 보기 전용 / Then 영업 실적 숫자를 읽을 수 있다(읽기 전용 화면)."""
    client, _ids = deal_env
    assert client.get("/api/v1/deal-numbers", headers=VIEWER).status_code == 200


# ---------------------------------------------------------------------------
# 밖으로 나가지 않는다 · 이전 파일
# ---------------------------------------------------------------------------


def test_only_the_route_and_the_copy_command_touch_the_amount_table():
    """예상 거래 금액은 거산 내부 숫자라 외부 AI·엑셀·보고서·MCP 도구로 나가면 안 된다(계약 C1
    내보내기 규칙). 그 표를 읽는 파일이 창구와 배포용 사본 만들기뿐인지 소스에서 확인한다."""
    root = Path(__file__).resolve().parents[3]
    found = subprocess.run(
        ["grep", "-rlE", "DealEstimate|rec_deal_estimate|deal_estimates|deal_numbers", "geosan"],
        cwd=root,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.split()
    assert sorted(path for path in found if path.endswith(".py")) == [
        "geosan/api/app.py",
        "geosan/api/record_reset.py",
        "geosan/api/routes/deal_estimates.py",
        "geosan/dashboard/deal_numbers.py",
        "geosan/records/models.py",
    ]


def _tables(db: Path) -> set[str]:
    with sqlite3.connect(db) as con:
        return {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def _columns(db: Path, table: str) -> set[str]:
    with sqlite3.connect(db) as con:
        return {row[1] for row in con.execute(f"PRAGMA table_info({table})")}


def test_migration_adds_the_table_and_can_be_undone_and_redone(tmp_path: Path) -> None:
    """Given 금액 표가 없는 옛 DB(rec_023) / When 최신으로 올림 → 되돌림 → 다시 올림
    / Then 표가 생겼다 없어졌다 다시 생기고, 다른 표는 그대로다."""
    db = tmp_path / "old.db"
    command.upgrade(alembic_config(db), BEFORE)
    before = _tables(db)
    assert "rec_deal_estimate" not in before
    assert upgrade_to_head(db) == [HEAD]
    assert _tables(db) == before | {"rec_deal_estimate"}
    assert _columns(db, "rec_deal_estimate") == {
        "estimate_id",
        "opp_id",
        "revenue_manwon",
        "cost_manwon",
        "unit_price_won",
        "unit_price_unit",
        "basis_note",
        "staff_key",
        "deleted_at",
        "deleted_by",
        "created_at",
        "created_by",
        "session_ref",
        "dataset_kind",
        "is_virtual",
    }
    assert downgrade(db, BEFORE) == [BEFORE]
    assert _tables(db) == before
    assert upgrade_to_head(db) == [HEAD]
    assert upgrade_to_head(db) == [HEAD]  # 다시 올려도 그대로
    assert current_revisions(db) == [HEAD]
    assert _tables(db) == before | {"rec_deal_estimate"}
