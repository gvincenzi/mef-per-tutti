#!/usr/bin/env python3
"""Verifica aggiornamenti sui cataloghi Open Data italiani (dati.gov.it / Eurostat) e compatta /data/."""
import json
import urllib.request
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

DATI_GOV_PACKAGES = {
    "bilancio_mef.json": "https://www.dati.gov.it/api/3/action/package_search?q=organization:ministero-dell-economia-e-delle-finanze&rows=1",
    "coesione_2021_2027.json": "https://www.dati.gov.it/api/3/action/package_search?q=organization:pcm-opencoesione&rows=1",
}


def fetch_latest_modified(api_url: str) -> str | None:
    try:
        req = urllib.request.Request(
            api_url,
            headers={"User-Agent": "Mozilla/5.0 (compatible; mef-per-tutti/1.0)", "Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            results = data.get("result", {}).get("results", [])
            if results:
                return str(results[0].get("metadata_modified", ""))[:10]
    except Exception as exc:
        print(f"Avviso controllo {api_url}: {exc}")
    return None


def main() -> None:
    for fname in ("bilancio_mef.json", "conti_ap_istat.json", "coesione_2021_2027.json"):
        path = DATA_DIR / fname
        if not path.exists():
            continue

        with path.open("r", encoding="utf-8") as f:
            payload = json.load(f)

        if fname in DATI_GOV_PACKAGES:
            remote_date = fetch_latest_modified(DATI_GOV_PACKAGES[fname])
            if remote_date:
                payload.setdefault("meta", {})["dati_gov_last_modified"] = remote_date

        compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        if path.read_text(encoding="utf-8") != compact:
            path.write_text(compact, encoding="utf-8")
            print(f"Aggiornato {fname}")
        else:
            print(f"Nessuna modifica per {fname}")


if __name__ == "__main__":
    main()
