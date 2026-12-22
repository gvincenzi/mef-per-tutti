#!/usr/bin/env python3
"""
Aggiornamento Open Data per MEF per Tutti:
1. Fonte primaria: catalogo nazionale dati.gov.it (MEF, ISTAT, PCM-OpenCoesione).
2. Fallback automatico (su 403/timeout da runner cloud): API Eurostat (conti ISTAT geo=IT) per conti_ap_istat.json.
"""
import json
import urllib.error
import urllib.request
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

DATI_GOV_ORGS = {
    "bilancio_mef.json": "ministero-dell-economia-e-delle-finanze",
    "conti_ap_istat.json": "istituto-nazionale-di-statistica-istat",
    "coesione_2021_2027.json": "pcm-opencoesione",
}

ESTAT_MAIN_IT = (
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_main"
    "?geo=IT&unit=MIO_EUR&sector=S13&sector=S1314&na_item=TE&na_item=TR&lastTimePeriod=2"
)


def http_get_json(url: str, timeout: int = 15) -> dict:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; mef-per-tutti/1.0)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_dati_gov_modified(org_slug: str) -> str | None:
    url = f"https://www.dati.gov.it/api/3/action/package_search?q=organization:{org_slug}&rows=1"
    try:
        data = http_get_json(url)
        results = data.get("result", {}).get("results", [])
        if results:
            return str(results[0].get("metadata_modified", ""))[:10]
    except urllib.error.HTTPError as exc:
        print(f"[dati.gov.it/{org_slug}] HTTP {exc.code} (WAF/blocco IP).")
    except Exception as exc:
        print(f"[dati.gov.it/{org_slug}] Non raggiungibile: {exc}")
    return None


def get_jsonstat_val(ds: dict, coords: dict) -> float | None:
    ids = ds.get("id", [])
    sizes = ds.get("size", [])
    index, stride = 0, 1
    for i in range(len(ids) - 1, -1, -1):
        dim = ids[i]
        cat_idx = ds.get("dimension", {}).get(dim, {}).get("category", {}).get("index", {})
        pos = cat_idx.get(coords[dim])
        if pos is None:
            return None
        index += pos * stride
        stride *= sizes[i]
    val = ds.get("value", {}).get(str(index))
    return float(val) * 1e6 if isinstance(val, (int, float)) else None


def fallback_eurostat_istat(payload: dict) -> bool:
    print("[Fallback Eurostat] Recupero conti ISTAT (geo=IT, S13 & S1314)...")
    try:
        estat = http_get_json(ESTAT_MAIN_IT, timeout=20)
    except Exception as exc:
        print(f"[Fallback Eurostat] Non raggiungibile: {exc}")
        return False

    years = sorted(estat.get("dimension", {}).get("time", {}).get("category", {}).get("index", {}).keys())
    if not years:
        return False

    latest_y = years[-1]
    updated = False

    for sector in ("S13", "S1314"):
        if sector not in payload:
            continue
        target_year = str(payload[sector]["year"])
        query_year = target_year if target_year in years else years[-1]
        te = get_jsonstat_val(
            estat, {"freq": "A", "unit": "MIO_EUR", "sector": sector, "na_item": "TE", "geo": "IT", "time": query_year}
        )
        tr = get_jsonstat_val(
            estat, {"freq": "A", "unit": "MIO_EUR", "sector": sector, "na_item": "TR", "geo": "IT", "time": query_year}
        )

        target_year = str(payload[sector]["year"])
        if te and tr:
            payload[sector]["totals"][target_year] = int(round(te))
            payload[sector]["recettes"]["total"] = int(round(tr))
            payload[sector]["recettes"]["totalBrut"] = int(round(tr))
            updated = True

    if updated and estat.get("updated"):
        payload.setdefault("meta", {})["eurostat_fallback_updated"] = str(estat["updated"])[:10]
    return updated


def main() -> None:
    for fname, org_slug in DATI_GOV_ORGS.items():
        path = DATA_DIR / fname
        if not path.exists():
            continue

        payload = json.loads(path.read_text(encoding="utf-8"))

        # 1. Tentativo primario su dati.gov.it
        remote_date = fetch_dati_gov_modified(org_slug)
        if remote_date:
            payload.setdefault("meta", {})["dati_gov_last_modified"] = remote_date
            print(f"[{fname}] Metadati aggiornati da dati.gov.it ({remote_date}).")
        elif fname == "conti_ap_istat.json":
            # 2. Fallback Eurostat per i conti ISTAT S13 / S1314
            if fallback_eurostat_istat(payload):
                print(f"[{fname}] Totali aggiornati tramite fallback Eurostat (dati ISTAT).")

        compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        if path.read_text(encoding="utf-8") != compact:
            path.write_text(compact, encoding="utf-8")
            print(f"Salvato {fname}")
        else:
            print(f"Nessuna modifica per {fname}")


if __name__ == "__main__":
    main()
