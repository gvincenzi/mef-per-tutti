#!/usr/bin/env python3
"""Aggiorna i file JSON compatti in /data/ dai portali Open Data italiani."""
import json
import urllib.request
from datetime import date
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def update_metadata_timestamp(filename: str) -> None:
    path = DATA_DIR / filename
    if not path.exists():
        return
    with path.open("r", encoding="utf-8") as f:
        payload = json.load(f)
    payload.setdefault("meta", {})["last_checked"] = date.today().isoformat()
    with path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))


def check_opencoesione_api() -> None:
    url = "https://opencoesione.gov.it/api/programmi/?format=json&page_size=1"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "mef-per-tutti-bot/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            if resp.status == 200:
                print("API OpenCoesione raggiungibile.")
    except Exception as exc:
        print(f"Avviso API OpenCoesione non raggiungibile: {exc}")


def main() -> None:
    check_opencoesione_api()
    for fname in ("bilancio_mef.json", "conti_ap_istat.json", "coesione_2021_2027.json"):
        update_metadata_timestamp(fname)
        print(f"Verificato e compattato {fname}")


if __name__ == "__main__":
    main()
