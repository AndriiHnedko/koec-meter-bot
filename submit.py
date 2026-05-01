#!/usr/bin/env python3
"""Передача показників лічильника на koec.com.ua."""

from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import NamedTuple, Optional

ACCOUNT = os.environ.get("KOEC_ACCOUNT") or "499999999"
BASE_URL = "https://koec.com.ua"
PAGE_PATH = "/page?root=63"
AJAX_PATH = "/ajax"
USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
)
LOG_PATH = Path(__file__).resolve().parent / "log.txt"
HTTP_TIMEOUT = 15


class ValidationResult(NamedTuple):
    address: str
    zones: int


_CSRF_META_RE = re.compile(r'<meta\s+name="csrf-token"\s+content="([^"]+)"')


def parse_csrf_token(html: str) -> str:
    """Extract the CSRF token from the page HTML."""
    match = _CSRF_META_RE.search(html)
    if not match:
        raise ValueError("CSRF token not found in HTML (page structure may have changed)")
    return match.group(1)


def parse_validation_response(text: str) -> Optional[ValidationResult]:
    """Parse the response from POST /ajax (validation step).

    Returns None when the account is unknown to the server.
    Otherwise returns ValidationResult with stripped address and zone count.
    `data[1]` (last payment amount) is intentionally ignored.
    """
    data = json.loads(text)
    if data is None:
        return None
    if not isinstance(data, list) or len(data) < 3:
        raise ValueError(f"Unexpected validation response shape: {text!r}")
    address = str(data[0]).strip()
    try:
        zones = int(data[2])
    except (TypeError, ValueError):
        raise ValueError(f"Zones value is not an int: {data[2]!r}")
    return ValidationResult(address=address, zones=zones)


def parse_submit_response(text: str) -> Optional[bool]:
    """Parse the response from POST /ajax (submit step).

    The server returns a JSON-encoded string containing inner JSON like
    '{"status":true}'. Returns True/False per the status field, or None on
    null / unexpected shape (caller logs raw text in that case).
    """
    try:
        outer = json.loads(text)
    except json.JSONDecodeError:
        return None
    if outer is None:
        return None
    if isinstance(outer, str):
        try:
            inner = json.loads(outer)
        except json.JSONDecodeError:
            return None
    else:
        inner = outer
    if not isinstance(inner, dict) or "status" not in inner:
        return None
    return bool(inner["status"])


def write_log_entry(reading: int, status: str, raw: str, log_path: Path = LOG_PATH) -> None:
    """Append one line to the log. I/O failures print to stderr but do not raise."""
    timestamp = datetime.now().astimezone().isoformat(timespec="seconds")
    line = f"{timestamp}  reading={reading}  status={status}  raw={raw!r}\n"
    try:
        with log_path.open("a", encoding="utf-8") as f:
            f.write(line)
    except OSError as exc:
        print(f"warning: failed to write log {log_path}: {exc}", file=sys.stderr)


def make_opener() -> urllib.request.OpenerDirector:
    """Build a URL opener with a fresh in-memory cookie jar."""
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def fetch_csrf(opener: urllib.request.OpenerDirector) -> str:
    """GET the form page; populate cookie jar; extract and return CSRF token."""
    req = urllib.request.Request(BASE_URL + PAGE_PATH, headers={"User-Agent": USER_AGENT})
    with opener.open(req, timeout=HTTP_TIMEOUT) as resp:
        html = resp.read().decode("utf-8")
    return parse_csrf_token(html)


def post_ajax(opener: urllib.request.OpenerDirector, csrf: str, body: bytes) -> str:
    """POST a urlencoded body to /ajax with the CSRF header set."""
    req = urllib.request.Request(
        BASE_URL + AJAX_PATH,
        data=body,
        method="POST",
        headers={
            "User-Agent": USER_AGENT,
            "X-Requested-With": "XMLHttpRequest",
            "X-CSRF-Token": csrf,
            "Referer": BASE_URL + PAGE_PATH,
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
    )
    with opener.open(req, timeout=HTTP_TIMEOUT) as resp:
        return resp.read().decode("utf-8")


def validate_account(
    opener: urllib.request.OpenerDirector, csrf: str, account: str
) -> Optional[ValidationResult]:
    body = urllib.parse.urlencode({"number": account}).encode("utf-8")
    return parse_validation_response(post_ajax(opener, csrf, body))


def send_reading(
    opener: urllib.request.OpenerDirector, csrf: str, account: str, reading: int
) -> tuple[Optional[bool], str]:
    """Returns (status, raw_text). status: True=accepted, False=rejected, None=unexpected."""
    body = urllib.parse.urlencode(
        [
            ("s_number[number]", account),
            ("s_number[count_zones]", "1"),
            ("s_number[arr][]", str(reading)),
        ]
    ).encode("utf-8")
    raw = post_ajax(opener, csrf, body)
    return parse_submit_response(raw), raw


def cmd_check() -> int:
    """Validate the account and print the address. No submission."""
    opener = make_opener()
    print("[1/2] Отримую CSRF-токен...")
    csrf = fetch_csrf(opener)
    print("[2/2] Перевіряю рахунок...")
    result = validate_account(opener, csrf, ACCOUNT)
    if result is None:
        print(f"      Сервер не знайшов рахунок {ACCOUNT}", file=sys.stderr)
        return 2
    print(f"      Адреса: {result.address}")
    print(f"      Кількість зон: {result.zones}")
    if result.zones != 1:
        print(
            f"      WARNING: очікується 1 зона, отримано {result.zones} - оновіть скрипт",
            file=sys.stderr,
        )
        return 2
    return 0


_REJECT_REASONS = (
    "невірний номер особового рахунку",
    "менше, ніж в попередній період",
    "значне відхилення від середнього",
    "переплутані зони (не наш випадок - у нас 1 зона)",
)


def cmd_submit(reading: int, skip_confirm: bool) -> int:
    """Validate, optionally prompt, then submit the reading."""
    opener = make_opener()
    print("[1/3] Отримую CSRF-токен...")
    csrf = fetch_csrf(opener)
    print("[2/3] Перевіряю рахунок...")
    result = validate_account(opener, csrf, ACCOUNT)
    if result is None:
        print(f"      Сервер не знайшов рахунок {ACCOUNT}", file=sys.stderr)
        return 2
    if result.zones != 1:
        print(
            f"      Очікується 1 зона, отримано {result.zones} - abort",
            file=sys.stderr,
        )
        return 2
    print(f"      Адреса: {result.address}")
    print()
    print(f"      Новий показник: {reading}")
    if not skip_confirm:
        try:
            answer = input("      Підтвердити відправку? [y/N]: ").strip().lower()
        except EOFError:
            answer = ""
        if answer != "y":
            print("      Скасовано")
            return 0
    print("[3/3] Відправляю...")
    status, raw = send_reading(opener, csrf, ACCOUNT, reading)
    if status is True:
        print("      ✓ Показники прийнято в обробку")
        write_log_entry(reading, "accepted", raw)
        return 0
    if status is False:
        print("      ✗ Показники не прийнято")
        print("      Можливі причини:")
        for reason in _REJECT_REASONS:
            print(f"        - {reason}")
        write_log_entry(reading, "rejected", raw)
        return 1
    print(f"      Несподівана відповідь сервера: {raw!r}", file=sys.stderr)
    write_log_entry(reading, "error", raw)
    return 2


def main() -> int:
    parser = argparse.ArgumentParser(description="Передача показників лічильника на koec.com.ua")
    parser.add_argument("reading", nargs="?", type=int, help="Новий показник (ціле число)")
    parser.add_argument("--check", action="store_true", help="Тільки перевірка рахунку")
    parser.add_argument("--yes", action="store_true", help="Без інтерактивного підтвердження")
    args = parser.parse_args()

    if args.check:
        return cmd_check()
    if args.reading is None:
        parser.error("потрібен показник (ціле число), або --check")
    return cmd_submit(args.reading, args.yes)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nПерервано", file=sys.stderr)
        sys.exit(130)
    except urllib.error.HTTPError as e:
        print(f"HTTP помилка: {e.code} {e.reason}", file=sys.stderr)
        sys.exit(2)
    except urllib.error.URLError as e:
        print(f"Мережева помилка: {e.reason}", file=sys.stderr)
        sys.exit(2)
    except ValueError as e:
        print(f"Помилка: {e}", file=sys.stderr)
        sys.exit(2)
