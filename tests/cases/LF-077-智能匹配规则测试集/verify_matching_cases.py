#!/usr/bin/env python3
"""LF-077 智能匹配规则参考实现与测试集校验脚本（只依赖 Python 标准库）。

用途：
1. 按 docs/requirements/智能匹配规则口径.md 的规则，对 cases.json 中每个用例计算各维度得分与总分；
2. 核对计算结果与 cases.json 中人工填写的期望值是否一致；
3. 加 --write 时，用计算结果重新生成 cases.json 的期望得分与数据集内汇总。

用法：
  python3 verify_matching_cases.py           # 只校验，不一致时退出码为 1
  python3 verify_matching_cases.py --write   # 重新生成期望值后再校验
"""
import json
import math
import sys
import unicodedata
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = json.loads((HERE / "dataset.json").read_text(encoding="utf-8"))
CASES_PATH = HERE / "cases.json"

W = DATA["weights"]
THRESHOLD = DATA["threshold"]
ACTIVE_LIMIT = DATA["activeLimitPerUser"]
LOCATIONS = {loc["code"]: loc for loc in DATA["locations"]}
CATEGORIES = set(DATA["categories"])
KEYWORD_SEPARATORS = set(",，、;；。.!！?？:：/\\|()（）[]【】{}<>《》\"'“”‘’~～·-—_+*=#@&")


def normalize_text(value):
    """NFKC（全角转半角、兼容字符归一）→ 英文小写 → 去首尾空白 → 连续空白折叠为一个半角空格。"""
    if value is None:
        return ""
    text = unicodedata.normalize("NFKC", str(value)).lower().strip()
    return " ".join(text.split())


def split_keywords(raw):
    """按空白与中英文标点切分关键词，归一化后去重并保持首次出现顺序。"""
    text = normalize_text(raw)
    tokens, buf = [], []
    for ch in text:
        if ch.isspace() or ch in KEYWORD_SEPARATORS:
            if buf:
                tokens.append("".join(buf))
                buf = []
        else:
            buf.append(ch)
    if buf:
        tokens.append("".join(buf))
    seen, result = set(), []
    for tok in tokens:
        if tok not in seen:
            seen.add(tok)
            result.append(tok)
    return result


def resolve_location(code, place_text):
    """优先使用合法的 location_code；否则按楼栋名与别名做最长子串匹配；都不命中为 OTHER。"""
    if code and code in LOCATIONS:
        return code
    text = normalize_text(place_text)
    best, best_len = "OTHER", 0
    for loc in DATA["locations"]:
        if loc["code"] == "OTHER":
            continue
        for alias in [loc["name"], *loc.get("aliases", [])]:
            a = normalize_text(alias)
            if a and a in text and len(a) > best_len:
                best, best_len = loc["code"], len(a)
    return best


def round_half_up(x):
    return int(math.floor(x + 0.5))


def day_diff(d1, d2):
    if not d1 or not d2:
        return None
    return abs((date.fromisoformat(d1) - date.fromisoformat(d2)).days)


def date_score(diff):
    if diff is None:
        return 0
    for limit, score in DATA["dateBuckets"]:
        if limit is not None and diff <= limit:
            return score
    return 0


def score(report, item):
    detail = {}
    rc = normalize_text(report.get("category"))
    ic = normalize_text(item.get("category"))
    # 「其他」是兜底分类，双方都为「其他」不代表同类，不得分类分。
    detail["category"] = W["category"] if rc and rc == ic and rc != normalize_text("其他") else 0

    rl = report.get("locationCode") or None
    il = resolve_location(item.get("locationCode"), item.get("pickupPlace"))
    detail["itemResolvedLocation"] = il
    if rl and rl != "OTHER" and il != "OTHER" and rl in LOCATIONS:
        if rl == il:
            detail["location"] = W["locationSame"]
        elif LOCATIONS[rl]["zone"] == LOCATIONS[il]["zone"]:
            detail["location"] = W["locationSameZone"]
        else:
            detail["location"] = 0
    else:
        detail["location"] = 0

    kws = split_keywords(report.get("keywords"))
    haystack = normalize_text(item.get("title", "")) + " " + normalize_text(item.get("description", ""))
    hits = [k for k in kws if k in haystack]
    detail["keywords"] = kws
    detail["keywordHits"] = hits
    detail["keyword"] = round_half_up(W["keyword"] * len(hits) / len(kws)) if kws else 0

    diff = day_diff(report.get("lostDate"), item.get("pickupDate"))
    detail["dateDiffDays"] = diff
    detail["date"] = date_score(diff)
    detail["total"] = detail["category"] + detail["location"] + detail["keyword"] + detail["date"]
    return detail


def simulate(case):
    """按事件顺序模拟：订阅状态变化、物品状态变化、审核通过触发匹配与去重。"""
    reports = {r["id"]: dict(r) for r in case.get("reports", [])}
    items = {i["id"]: dict(i) for i in case.get("items", [])}
    users = case.get("users", {})
    dedup = set()
    notifications = []
    evaluations = []

    def active_count(user_id, exclude=None):
        return sum(1 for r in reports.values()
                   if r["userId"] == user_id and r["status"] == "ACTIVE" and r["id"] != exclude)

    for ev in case["events"]:
        kind = ev["type"]
        if kind == "CREATE_REPORT":
            rep = dict(ev["report"])
            if active_count(rep["userId"]) >= ACTIVE_LIMIT:
                evaluations.append({"event": kind, "reportId": rep["id"], "result": "REJECTED_LIMIT"})
                continue
            rep["status"] = "ACTIVE"
            reports[rep["id"]] = rep
        elif kind == "EDIT_REPORT":
            reports[ev["reportId"]].update(ev["changes"])
        elif kind == "CLOSE_REPORT":
            reports[ev["reportId"]]["status"] = "CLOSED"
        elif kind == "REOPEN_REPORT":
            rep = reports[ev["reportId"]]
            if rep["status"] == "CLOSED":
                if active_count(rep["userId"]) >= ACTIVE_LIMIT:
                    evaluations.append({"event": kind, "reportId": rep["id"], "result": "REJECTED_LIMIT"})
                    continue
                rep["status"] = "ACTIVE"
        elif kind == "SET_ITEM_STATUS":
            items[ev["itemId"]]["itemStatus"] = ev["status"]
        elif kind == "EDIT_ITEM":
            items[ev["itemId"]].update(ev["changes"])
        elif kind == "AUDIT_APPROVE":
            item = items[ev["itemId"]]
            if item["itemStatus"] != "PENDING_AUDIT":
                evaluations.append({"event": kind, "itemId": item["id"], "result": "NO_TRANSITION"})
                continue
            item["itemStatus"] = "AVAILABLE"
            for rep in sorted(reports.values(), key=lambda r: r["id"]):
                outcome = {"event": kind, "itemId": item["id"], "reportId": rep["id"]}
                if rep["status"] != "ACTIVE":
                    outcome["result"] = "SKIP_CLOSED"
                elif users.get(rep["userId"], {}).get("accountStatus", "ACTIVE") != "ACTIVE":
                    outcome["result"] = "SKIP_USER_LIMITED"
                elif rep["userId"] == item["publisherId"]:
                    outcome["result"] = "SKIP_OWN_ITEM"
                else:
                    d = score(rep, item)
                    outcome.update({k: d[k] for k in ("category", "location", "keyword", "date", "total",
                                                      "keywordHits", "dateDiffDays", "itemResolvedLocation")})
                    if d["total"] < THRESHOLD:
                        outcome["result"] = "BELOW_THRESHOLD"
                    elif (rep["id"], item["id"]) in dedup:
                        outcome["result"] = "SKIP_DUPLICATE"
                    else:
                        dedup.add((rep["id"], item["id"]))
                        notifications.append({"userId": rep["userId"], "reportId": rep["id"],
                                              "itemId": item["id"], "notifyType": "MATCH_FOUND"})
                        outcome["result"] = "NOTIFY"
                evaluations.append(outcome)
        else:
            raise ValueError("未知事件类型：" + kind)
    return evaluations, notifications


def main():
    write = "--write" in sys.argv
    cases_doc = json.loads(CASES_PATH.read_text(encoding="utf-8"))
    failures = []
    summary = {"total": 0, "byKind": {}, "notify": 0, "noNotify": 0}
    for case in cases_doc["cases"]:
        evaluations, notifications = simulate(case)
        summary["total"] += 1
        summary["byKind"][case["kind"]] = summary["byKind"].get(case["kind"], 0) + 1
        summary["notify" if notifications else "noNotify"] += 1
        computed = {
            "evaluations": evaluations,
            "notifications": notifications,
            "notificationCount": len(notifications),
        }
        if write:
            case["expected"] = computed
            continue
        if case.get("expected") != computed:
            failures.append((case["id"], case.get("expected"), computed))
    if write:
        cases_doc["summary"] = summary
        CASES_PATH.write_text(json.dumps(cases_doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("已重新生成期望值")
        failures = []
        cases_doc = json.loads(CASES_PATH.read_text(encoding="utf-8"))
        for case in cases_doc["cases"]:
            evaluations, notifications = simulate(case)
            if case.get("expected") != {"evaluations": evaluations, "notifications": notifications,
                                        "notificationCount": len(notifications)}:
                failures.append((case["id"], None, None))
    print(json.dumps(summary, ensure_ascii=False))
    if failures:
        for cid, exp, got in failures:
            print("不一致：", cid)
            print("  期望：", json.dumps(exp, ensure_ascii=False))
            print("  计算：", json.dumps(got, ensure_ascii=False))
        sys.exit(1)
    print("全部用例期望值与规则计算结果一致")


if __name__ == "__main__":
    main()
