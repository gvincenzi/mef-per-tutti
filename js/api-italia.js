// js/api-italia.js
import { storage } from './storage.js';
import { ITALIA_CONFIG } from './config.js';

async function fetchJsonCached(cacheKey, url) {
  const cached = storage.getCache(cacheKey);
  if (cached) return cached;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Impossibile caricare ${url} (HTTP ${res.status})`);
  const json = await res.json();
  storage.setCache(cacheKey, json, 1440);
  return json;
}

export async function loadBilancioMef() {
  const raw = await fetchJsonCached('bilancio_mef_v1', ITALIA_CONFIG.dataPaths.bilancio);
  return {
    scope: 'bilancio',
    years: raw.years,
    defaultYear: 2025,
    missionsData: { totals: raw.totals, missions: raw.missions },
    recettesData: raw.recettes,
    meta: raw.meta,
  };
}

export async function loadContiIstat(sectorCode) {
  const raw = await fetchJsonCached('conti_ap_istat_v1', ITALIA_CONFIG.dataPaths.apIstat);
  const sector = raw[sectorCode];
  if (!sector) throw new Error(`Settore ISTAT non trovato: ${sectorCode}`);
  return {
    scope: sectorCode === 'S13' ? 'ap' : 'previdenza',
    years: [{ year: sector.year, label: `Consuntivo ${sector.year} (ISTAT)` }],
    defaultYear: sector.year,
    missionsData: { totals: sector.totals, missions: sector.missions },
    recettesData: sector.recettes,
    meta: raw.meta,
  };
}

export async function loadCoesione() {
  const raw = await fetchJsonCached('coesione_2127_v1', ITALIA_CONFIG.dataPaths.coesione);
  return {
    scope: 'coesione',
    years: [{ year: raw.year, label: `Ciclo 2021-2027 (agg. ${raw.year})` }],
    defaultYear: raw.year,
    missionsData: { totals: raw.totals, missions: raw.missions },
    recettesData: raw.recettes,
    pagamentiEffettivi: raw.pagamenti_effettivi,
    meta: raw.meta,
  };
}
