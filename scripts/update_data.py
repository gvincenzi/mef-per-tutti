#!/usr/bin/env python3
"""
Aggiornamento Open Data per MEF per Tutti:
1. Fonte primaria: catalogo nazionale dati.gov.it (MEF, ISTAT, PCM-OpenCoesione).
2. Fallback automatico (su 403/timeout da runner cloud): API Eurostat (conti ISTAT geo=IT) per conti_ap_istat.json.
"""
import json
import urllib.error
import urllib.parse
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

ESTAT_EXP_BASE = (
    "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/gov_10a_exp"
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


def build_cofog_url(cofog_codes: list[str]) -> str:
    params: list[tuple[str, str]] = [
        ("geo", "IT"),
        ("unit", "MIO_EUR"),
        ("sector", "S13"),
        ("sector", "S1314"),
        ("na_item", "TE"),
        ("lastTimePeriod", "3"),
    ]
    for code in sorted(set(cofog_codes)):
        params.append(("cofog99", code))
    return f"{ESTAT_EXP_BASE}?{urllib.parse.urlencode(params)}"


def rescale_subfunctions(mission: dict, target_year: str, old_val: int, new_val: int) -> None:
    subs = mission.get("subFunctions") or []
    if not subs or old_val <= 0:
        return
    if len(subs) == 1:
        subs[0].setdefault("amounts", {})[target_year] = new_val
        return

    ratio = new_val / old_val
    running_sum = 0
    for idx, sub in enumerate(subs):
        sub_amounts = sub.setdefault("amounts", {})
        if idx == len(subs) - 1:
            sub_amounts[target_year] = max(0, new_val - running_sum)
        else:
            scaled = int(round(sub_amounts.get(target_year, 0) * ratio))
            sub_amounts[target_year] = scaled
            running_sum += scaled


def fallback_eurostat_istat(payload: dict) -> bool:
    print("[Fallback Eurostat] Recupero conti ISTAT (geo=IT, S13 & S1314)...")
    try:
        estat = http_get_json(ESTAT_MAIN_IT, timeout=20)
    except Exception as exc:
        print(f"[Fallback Eurostat] gov_10a_main non raggiungibile: {exc}")
        return False

    cofog_codes = [
        m["code"]
        for sector in ("S13", "S1314")
        for m in payload.get(sector, {}).get("missions", [])
        if m.get("code")
    ]
    estat_exp = None
    if cofog_codes:
        try:
            estat_exp = http_get_json(build_cofog_url(cofog_codes), timeout=20)
        except Exception as exc:
            print(f"[Fallback Eurostat] gov_10a_exp non raggiungibile: {exc}")

    years = sorted(estat.get("dimension", {}).get("time", {}).get("category", {}).get("index", {}).keys())
    if not years:
        return False

    exp_years = (
        sorted(estat_exp.get("dimension", {}).get("time", {}).get("category", {}).get("index", {}).keys())
        if estat_exp
        else []
    )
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

        if te and tr:
            payload[sector]["totals"][target_year] = int(round(te))
            payload[sector]["recettes"]["total"] = int(round(tr))
            payload[sector]["recettes"]["totalBrut"] = int(round(tr))
            updated = True

        # Riallineamento delle singole voci COFOG da gov_10a_exp
        if estat_exp and exp_years:
            exp_query_year = query_year if query_year in exp_years else exp_years[-1]
            for mission in payload[sector].get("missions", []):
                code = mission.get("code")
                if not code:
                    continue
                val = get_jsonstat_val(
                    estat_exp,
                    {
                        "freq": "A",
                        "unit": "MIO_EUR",
                        "sector": sector,
                        "cofog99": code,
                        "na_item": "TE",
                        "geo": "IT",
                        "time": exp_query_year,
                    },
                )
                if val is not None and val > 0:
                    amounts = mission.setdefault("amounts", {})
                    old_val = amounts.get(target_year, 0)
                    new_val = int(round(val))
                    amounts[target_year] = new_val
                    rescale_subfunctions(mission, target_year, old_val, new_val)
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
                print(f"[{fname}] Totali e voci COFOG aggiornati tramite fallback Eurostat (dati ISTAT).")

        compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        if path.read_text(encoding="utf-8") != compact:
            path.write_text(compact, encoding="utf-8")
            print(f"Salvato {fname}")
        else:
            print(f"Nessuna modifica per {fname}")


if __name__ == "__main__":
    main()
