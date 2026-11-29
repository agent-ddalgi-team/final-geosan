"""Collect annual public filings for existing local candidates without writing to SQLite."""

import json
import os
import re
import sqlite3
import time
from collections import defaultdict
from contextlib import closing
from datetime import date
from functools import cache
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlencode
from urllib.request import urlopen
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

import typer
from dotenv import dotenv_values

from geosan.api.schemas import AnnualRevenue, FinancialAmount
from geosan.opportunity.queries import normalize_address, normalize_name
from geosan.rules.codes import Purpose, SecurityGrade
from geosan.storage.engine import database_path

FSC = "https://apis.data.go.kr/1160100/service/"
FSC_BASIC = "GetCorpBasicInfoService_V2/getCorpOutline_V2"
FSC_FINANCE = "GetFinaStatInfoService_V2/getSummFinaStat_V2"
FSC_SOURCE = "https://www.data.go.kr/data/15043459/openapi.do"
DART = "https://opendart.fss.or.kr/api/"
DART_REPORT = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="
KEYS = ("FSC_CORP_BASIC_SERVICE_KEY", "FSC_FINANCIAL_SERVICE_KEY", "OPENDART_API_KEY")
FSC_FIELDS = {
    "annualRevenue": "enpSaleAmt",
    "operatingProfit": "enpBzopPft",
    "netIncome": "enpCrtmNpf",
    "totalAssets": "enpTastAmt",
    "totalLiabilities": "enpTdbtAmt",
}
DART_FIELDS = {
    ("IS", "매출액"): "annualRevenue",
    ("IS", "수익(매출액)"): "annualRevenue",
    ("IS", "영업수익"): "annualRevenue",
    ("IS", "영업이익"): "operatingProfit",
    ("IS", "영업이익(손실)"): "operatingProfit",
    ("IS", "당기순이익"): "netIncome",
    ("IS", "당기순이익(손실)"): "netIncome",
    ("BS", "자산총계"): "totalAssets",
    ("BS", "부채총계"): "totalLiabilities",
}
CORPORATE_MARK = re.compile(r"주식회사|유한회사|\(주\)|\(유\)|㈜|㈲")


class FinanceError(Exception):
    """A sanitized external API error that can be printed without query parameters."""


def _name(value: str) -> str:
    return normalize_name(CORPORATE_MARK.sub("", value))


def _matches(candidate, name, number, address) -> bool:
    if not name or _name(candidate["name"]) != _name(name):
        return False
    if candidate["biz_number"] and number:
        return candidate["biz_number"] == re.sub(r"[^0-9]", "", str(number))
    return bool(address and normalize_address(candidate["address"]) == normalize_address(address))


def _request(url, params):
    for attempt in range(2):
        try:
            with urlopen(url + "?" + urlencode(params), timeout=20) as response:
                raw = response.read(32_000_001)
            if len(raw) > 32_000_000:
                raise FinanceError("응답 크기 초과")
            return raw
        except HTTPError as exc:
            if attempt or exc.code not in {500, 502, 503, 504}:
                raise FinanceError(f"HTTP {exc.code}") from None
        except (URLError, TimeoutError):
            if attempt:
                raise FinanceError("연결 실패") from None
        time.sleep(1)
    raise AssertionError("request attempts exhausted")


def _json(raw):
    try:
        value = json.loads(raw)
    except ValueError:
        raise FinanceError("응답 형식 오류") from None
    if not isinstance(value, dict):
        raise FinanceError("응답 형식 오류")
    return value


class FinanceLookup:
    def __init__(self, keys):
        self.keys = keys
        self.fsc_rows = cache(self.fsc_rows)
        self.dart_json = cache(self.dart_json)

    def fsc_rows(self, endpoint, **filters):
        key = unquote(self.keys[KEYS[0] if endpoint == FSC_BASIC else KEYS[1]])
        rows = []
        for page in range(1, 11):
            payload = _json(
                _request(
                    FSC + endpoint,
                    {
                        "serviceKey": key,
                        "resultType": "json",
                        "numOfRows": 1000,
                        "pageNo": page,
                        **filters,
                    },
                )
            )
            try:
                response = payload["response"]
                code = str(response["header"]["resultCode"])
                if code == "03":
                    return rows
                if code not in {"0", "00"}:
                    raise FinanceError(f"금융위 오류 코드 {code if code.isdecimal() else '미상'}")
                body = response["body"]
                items = body.get("items") or {}
                page_rows = items.get("item", []) if isinstance(items, dict) else items
                if isinstance(page_rows, dict):
                    page_rows = [page_rows]
                if not isinstance(page_rows, list) or not all(
                    isinstance(row, dict) for row in page_rows
                ):
                    raise FinanceError("금융위 응답 형식 오류")
                rows.extend(page_rows)
                if len(rows) >= int(body["totalCount"]):
                    return rows
                if not page_rows:
                    raise FinanceError("금융위 응답 페이지 누락")
            except (KeyError, TypeError, ValueError):
                raise FinanceError("금융위 응답 형식 오류") from None
        raise FinanceError("금융위 검색 결과 페이지 한도 초과")

    def dart_json(self, endpoint, **filters):
        time.sleep(0.15)
        data = _json(_request(DART + endpoint, {"crtfc_key": self.keys[KEYS[2]], **filters}))
        status = str(data.get("status"))
        if status == "013":
            return {}
        if status != "000":
            raise FinanceError(f"OpenDART 오류 코드 {status if status.isdecimal() else '미상'}")
        return data

    def dart_codes(self, wanted):
        raw = _request(DART + "corpCode.xml", {"crtfc_key": self.keys[KEYS[2]]})
        names = defaultdict(set)
        try:
            with ZipFile(BytesIO(raw)) as archive:
                xml = archive.getinfo("CORPCODE.xml")
                if xml.file_size > 100_000_000:
                    raise FinanceError("OpenDART 법인 목록 크기 초과")
                with archive.open(xml) as stream:
                    for _, element in ElementTree.iterparse(stream, events=("end",)):
                        if element.tag == "list":
                            name = _name(element.findtext("corp_name", ""))
                            code = element.findtext("corp_code", "")
                            if name in wanted and re.fullmatch(r"[0-9]{8}", code):
                                names[name].add(code)
                            element.clear()
        except (BadZipFile, KeyError, ElementTree.ParseError):
            raise FinanceError("OpenDART 법인 목록을 읽지 못했습니다") from None
        return names

    def fsc_company(self, candidate):
        company_name = candidate["name"]
        codes = set()
        for term in dict.fromkeys((CORPORATE_MARK.sub("", company_name).strip(), company_name)):
            if not term:
                continue
            for row in self.fsc_rows(FSC_BASIC, corpNm=term):
                code = str(row.get("crno", ""))
                address = " ".join(str(row.get(key) or "") for key in ("enpBsadr", "enpDtadr"))
                if re.fullmatch(r"[0-9]{13}", code) and any(
                    _matches(candidate, row.get("corpNm"), row.get("bzno"), value)
                    for value in (row.get("enpBsadr"), address)
                ):
                    codes.add(code)
        return next(iter(codes)) if len(codes) == 1 else None

    def dart_company(self, candidate, codes, fsc_code):
        matches = set()
        for code in sorted(codes):
            profile = self.dart_json("company.json", corp_code=code)
            if (fsc_code and profile.get("jurir_no") == fsc_code) or _matches(
                candidate, profile.get("corp_name"), profile.get("bizr_no"), profile.get("adres")
            ):
                matches.add(code)
        return next(iter(matches)) if len(matches) == 1 else None

    def fsc_values(self, code, year):
        rows = self.fsc_rows(FSC_FINANCE, crno=code, bizYear=year)
        for row in sorted(rows, key=lambda item: str(item.get("basDt", ""))):
            if str(row.get("crno")) != code or str(row.get("bizYear")) != str(year):
                continue
            scope = {
                "120": "OFS",
                "110": "CFS",
                "ifrs_SeparateMember": "OFS",
                "ifrs_ConsolidatedMember": "CFS",
            }.get(row.get("fnclDcd"))
            if scope and row.get("curCd") == "KRW":
                for field, key in FSC_FIELDS.items():
                    yield field, row.get(key), scope, FSC_SOURCE, "금융위원회 기업 재무정보"

    def dart_values(self, code, year):
        payload = self.dart_json(
            "fnlttSinglAcnt.json", corp_code=code, bsns_year=year, reprt_code="11011"
        )
        rows = payload.get("list", [])
        if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
            raise FinanceError("OpenDART 재무 응답 형식 오류")
        for row in rows:
            scope = row.get("fs_div")
            receipt = str(row.get("rcept_no", ""))
            statement = "IS" if row.get("sj_div") == "CIS" else row.get("sj_div")
            field = DART_FIELDS.get((statement, row.get("account_nm")))
            if (
                field
                and scope in {"OFS", "CFS"}
                and row.get("currency") == "KRW"
                and re.fullmatch(r"[0-9]{14}", receipt)
            ):
                url = DART_REPORT + receipt
                yield field, row.get("thstrm_amount"), scope, url, "DART 공시 원문"


def _rank(value):
    return (
        value["fiscalYear"],
        value.get("statementScope") != "CFS",
        value["sourceUrl"].startswith(DART_REPORT),
        value["sourceUrl"],
    )


def _collect(previous, candidate, lookup, dart_codes, years, errors):
    name, address = candidate["name"], candidate["address"]
    if previous.get("name") != name or previous.get("address") != address:
        previous = {}
    values = dict(previous.get("financialMetrics") or {})
    if previous.get("annualRevenue"):
        values["annualRevenue"] = previous["annualRevenue"]

    fsc_code = None
    for provider in ("금융위", "OpenDART"):
        try:
            if provider == "금융위":
                fsc_code = lookup.fsc_company(candidate)
                code, collect = fsc_code, lookup.fsc_values
            else:
                code = lookup.dart_company(candidate, dart_codes.get(_name(name), ()), fsc_code)
                collect = lookup.dart_values
            if code:
                for year in years:
                    for field, amount, scope, url, source in collect(code, year):
                        amount = str(amount).replace(",", "").strip()
                        if not re.fullmatch(r"(?:0|-?[1-9][0-9]{0,23})", amount):
                            continue
                        value = dict(
                            amountKrw=amount, fiscalYear=year, sourceName=source, sourceUrl=url
                        )
                        if field == "annualRevenue":
                            if amount.startswith("-"):
                                continue
                            AnnualRevenue.model_validate(value)
                        else:
                            value["statementScope"] = scope
                            FinancialAmount.model_validate(value)
                        if not values.get(field) or _rank(value) >= _rank(values[field]):
                            values[field] = value
        except FinanceError as exc:
            errors.add(f"{provider} {exc}")
    return {
        "name": name,
        "address": address,
        "annualRevenue": values.pop("annualRevenue", None),
        "financialMetrics": values,
    }


def _candidates(db):
    with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)) as connection:
        connection.row_factory = sqlite3.Row
        return connection.execute(
            """SELECT c.customer_id, c.name, c.address, c.biz_number FROM opp_customer c
               WHERE c.is_virtual = 0 AND c.security_grade = ? AND EXISTS (
                   SELECT 1 FROM opp_opportunity o WHERE o.customer_id = c.customer_id
                   AND o.is_virtual = 0 AND o.purpose = ?
               ) ORDER BY c.customer_id""",
            (SecurityGrade.PUBLIC.value, Purpose.NEW_PROPOSAL.value),
        ).fetchall()


def _save(path, rows):
    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            json.dump(rows, stream, ensure_ascii=False, indent=2)
            stream.close()
            temporary.replace(path)
        finally:
            stream.close()
            temporary.unlink(missing_ok=True)


def run_fetch_financials() -> int:
    config = dotenv_values(".env", interpolate=False) if Path(".env").is_file() else {}
    keys = {name: (os.environ.get(name) or config.get(name) or "").strip() for name in KEYS}
    missing = [name for name, value in keys.items() if not value]
    if missing:
        typer.echo(".env에 필요한 키를 설정해 주세요: " + ", ".join(missing), err=True)
        return 1
    db = database_path()
    try:
        candidates = _candidates(db)
    except sqlite3.Error:
        typer.echo("DB를 읽을 수 없습니다. GEOSAN_DB_PATH와 DB 상태를 확인해 주세요.", err=True)
        return 1
    if not candidates:
        typer.echo("조회할 공개 신규 거래처 후보가 없습니다.")
        return 0
    path = db.with_suffix(".annual-revenue.json")
    lock = path.with_suffix(".lock")
    try:
        lock.touch(exist_ok=False)
    except OSError:
        typer.echo("재무 결과를 잠글 수 없습니다. 같은 명령이 실행 중인지 확인해 주세요.", err=True)
        return 2
    try:
        rows = _json(path.read_bytes()) if path.exists() else {}
        lookup = FinanceLookup(keys)
        errors = set()
        failed = 0
        dart_unavailable = False
        try:
            dart_codes = lookup.dart_codes({_name(row["name"]) for row in candidates})
        except FinanceError as exc:
            dart_codes = {}
            dart_unavailable = True
            errors.add(f"OpenDART {exc}")
        years = range(date.today().year - 1, date.today().year - 4, -1)
        found = 0
        for candidate in candidates:
            key = candidate["customer_id"]
            row_errors = set()
            result = _collect(rows.get(key, {}), candidate, lookup, dart_codes, years, row_errors)
            if result["annualRevenue"] or result["financialMetrics"]:
                rows[key] = result
                found += 1
            if dart_unavailable or row_errors:
                failed += 1
            errors.update(row_errors)
        if found:
            _save(path, rows)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, FinanceError):
        typer.echo(
            "재무 결과 처리 또는 저장에 실패했습니다. 기존 결과 파일을 확인해 주세요.", err=True
        )
        return 2
    finally:
        lock.unlink(missing_ok=True)
    typer.echo(
        f"조회 {len(candidates)}곳 · 확인 {found}곳 · "
        f"미확인 {len(candidates) - found}곳 · 오류 {failed}곳"
    )
    for error in sorted(errors):
        typer.echo(error, err=True)
    return 2 if errors else 0
