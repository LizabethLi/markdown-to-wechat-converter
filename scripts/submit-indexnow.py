#!/usr/bin/env python3
"""Submit canonical sitemap URLs to the public IndexNow endpoint."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
HOST = "lizabethli.github.io"
BASE = f"https://{HOST}/markdown-to-wechat-converter/"
KEY = "03aed373ab1dd83cd5e5a640b32e1ee9"
KEY_LOCATION = f"{BASE}{KEY}.txt"
ENDPOINT = "https://api.indexnow.org/indexnow"


def canonical_urls() -> list[str]:
    tree = ET.parse(ROOT / "sitemap.xml")
    namespace = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls = [node.text.strip() for node in tree.findall("sm:url/sm:loc", namespace) if node.text]
    if not urls or any(not url.startswith(BASE) for url in urls):
        raise ValueError("sitemap contains no canonical project URLs or an out-of-scope URL")
    return urls


def payload() -> dict[str, object]:
    return {
        "host": HOST,
        "key": KEY,
        "keyLocation": KEY_LOCATION,
        "urlList": canonical_urls(),
    }


def submit(data: dict[str, object]) -> int:
    request = urllib.request.Request(
        ENDPOINT,
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "Markdown-Publishing-Toolkit-IndexNow/1.0"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            urls = data.get("urlList")
            submitted = len(urls) if isinstance(urls, list) else 0
            print(json.dumps({"status": response.status, "submitted": submitted, "endpoint": ENDPOINT}))
            return 0 if response.status in (200, 202) else 1
    except urllib.error.HTTPError as error:
        message = error.read().decode("utf-8", errors="replace")
        print(json.dumps({"status": error.code, "error": message, "endpoint": ENDPOINT}), file=sys.stderr)
        return 1


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="print the validated payload without submitting")
    args = parser.parse_args()
    data = payload()
    if args.dry_run:
        print(json.dumps(data, ensure_ascii=False))
        return 0
    return submit(data)


if __name__ == "__main__":
    raise SystemExit(main())
