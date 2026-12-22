// js/main.js
import { storage } from './storage.js';
import { ITALIA_CONFIG } from './config.js';
import { loadBilancioMef, loadContiIstat, loadCoesione } from './api-italia.js';

const budgetContainer = document.getElementById('budget-container');
const themeBtn = document.getElementById('theme-btn');

const SCOPES = {
  ap: {
    id: 'ap',
    label: 'Amministrazioni Pubbliche (AP)',
    subtitle: 'Conto economico consolidato ISTAT / Eurostat (Stato, Enti locali, Enti di previdenza)',
    depBadge: 'Funzioni COFOG',
    recBadge: 'Entrate • Conti AP',
    depTitle: 'Dove va la spesa pubblica totale?',
    recSubtitle: 'Imposte dirette, indirette e contributi sociali',
  },
  bilancio: {
    id: 'bilancio',
    label: 'Bilancio dello Stato (MEF)',
    subtitle: 'Missioni di spesa ed entrate del Bilancio dello Stato (MEF / Ragioneria Generale)',
    depBadge: 'Missioni di spesa',
    recBadge: 'Entrate • Bilancio Stato',
    depTitle: 'Come spende lo Stato italiano?',
    recSubtitle: 'IRPEF, IVA, IRES, Accise e altri tributi',
  },
  previdenza: {
    id: 'previdenza',
    label: 'Previdenza e Assistenza',
    subtitle: 'INPS e casse previdenziali (Sottosettore S1314 ISTAT)',
    depBadge: 'Prestazioni sociali',
    recBadge: 'Finanziamento previdenziale',
    depTitle: 'Dove vanno pensioni e tutele?',
    recSubtitle: 'Contributi sociali e trasferimenti dallo Stato',
  },
  coesione: {
    id: 'coesione',
    label: 'Fondi UE & Coesione 2021-2027',
    subtitle: 'Catalogo PCM - OpenCoesione: risorse programmate vs pagamenti effettivi',
    depBadge: 'Aree & Programmi',
    recBadge: 'Fonti di finanziamento',
    depTitle: 'Dove sono allocate le risorse UE?',
    recSubtitle: 'Fondi UE (FESR, FSE+, JTF) + Cofinanziamento nazionale',
  },
};

let currentScope = 'ap';
let currentData = null;
let selectedYear = 2024;
let selectedUnit = 'mde'; // 'mde' | 'per1000'
let selectedItem = null;

let exploreMissions = false;
let missionQuery = '';
let amountFilter = 'all';

const fmtInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt2 = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = String(str ?? '');
  return div.innerHTML;
}

function normalizeText(str) {
  return String(str ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function getMissionAmount(m, year = selectedYear) {
  return m?.amounts?.[year] || 0;
}

function formatMoney(euros, totalDepenses) {
  if (selectedUnit === 'per1000' && totalDepenses > 0) {
    const val = Math.round((euros / totalDepenses) * 1000);
    return `${fmtInt.format(val)} €`;
  }
  const mde = euros / 1e9;
  if (Math.abs(mde) >= 10) return `${fmt1.format(mde)} Md€`;
  if (Math.abs(mde) >= 1) return `${fmt2.format(mde)} Md€`;
  return `${fmtInt.format(Math.round(euros / 1e6))} M€`;
}

function getMissionColor(name) {
  const n = name.toLowerCase();
  if (n.includes('pension') || n.includes('previden') || n.includes('protezione sociale') || n.includes('famiglia')) return '#ec4899';
  if (n.includes('sanit') || n.includes('salute')) return '#10b981';
  if (n.includes('istruzione') || n.includes('universit') || n.includes('ricerca')) return '#3b82f6';
  if (n.includes('difesa') || n.includes('ordine pubblico') || n.includes('sicurezza')) return '#1d4ed8';
  if (n.includes('ambiente') || n.includes('sostenibile')) return '#16a34a';
  if (n.includes('debito') || n.includes('servizi pubblici')) return '#f59e0b';
  if (n.includes('mezzogiorno') || n.includes('coesione')) return '#0ea5e9';
  return '#6366f1';
}

/* ==========================================
   TEMA & SELETTORI
   ========================================== */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeBtn.innerHTML =
    theme === 'light'
      ? '🌙 <span class="btn-label">Scuro</span>'
      : '☀️ <span class="btn-label">Chiaro</span>';
}

function initTheme() {
  const saved = localStorage.getItem('mpt_theme') || 'dark';
  applyTheme(saved);
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next);
    localStorage.setItem('mpt_theme', next);
  });
}

function renderYearSelector() {
  const container = document.getElementById('year-selector');
  if (!container || !currentData) return;

  container.innerHTML = currentData.years
    .map(
      (y) =>
        `<button class="seg-btn ${y.year === selectedYear ? 'active' : ''}" data-year="${y.year}">${escapeHtml(y.label)}</button>`
    )
    .join('');

  container.querySelectorAll('[data-year]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedYear = Number(btn.dataset.year);
      renderCockpit();
    });
  });
}

function initScopeSelector() {
  document.querySelectorAll('[data-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.scope;
      if (next === currentScope) return;
      document.querySelectorAll('[data-scope]').forEach((b) => {
        const active = b.dataset.scope === next;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      currentScope = next;
      selectedItem = null;
      exploreMissions = false;
      missionQuery = '';
      amountFilter = 'all';
      loadCurrentScope();
    });
  });
}

/* ==========================================
   HERO & REGOLA DEI 1.000 €
   ========================================== */
function renderHero() {
  if (!currentData) return;
  const { missionsData, recettesData } = currentData;
  const totalDep = missionsData.totals[selectedYear] || 0;
  const totalRec = recettesData.total || 0;

  if (currentScope === 'coesione') {
    const pagato = currentData.pagamentiEffettivi || 0;
    const pctPagato = totalDep > 0 ? Math.round((pagato / totalDep) * 100) : 0;
    const pagatoPer1000 = totalDep > 0 ? Math.round((pagato / totalDep) * 1000) : 0;

    document.getElementById('kpi-depenses').textContent = `${fmt1.format(totalDep / 1e9)} Md€`;
    document.getElementById('kpi-depenses-label').textContent = 'Programmato';
    document.getElementById('kpi-recettes').textContent = `${fmt1.format(pagato / 1e9)} Md€`;
    document.getElementById('kpi-recettes-label').textContent = 'Pagamenti effettivi';
    document.getElementById('kpi-solde').textContent = `${pctPagato}%`;
    document.getElementById('kpi-solde-label').textContent = 'Avanzamento';

    document.getElementById('rule-1000-bar').innerHTML =
      `Regola dei 1.000 € : su <strong>1.000 €</strong>&nbsp;programmati nel ciclo 2021-2027, <strong>${fmtInt.format(pagatoPer1000)} €</strong>&nbsp;risultano già pagati (${pctPagato}%)`;
    document.getElementById('hero-mobile-text').textContent = `Coesione 2021-2027 : ${fmt1.format(totalDep / 1e9)} Md€`;
    document.getElementById('hero-mobile-badge').textContent = `${pctPagato}% pagato`;
  } else {
    const solde = totalRec - totalDep;
    const deficit = Math.max(0, -solde);
    const pctCredit = totalDep > 0 ? Math.round((deficit / totalDep) * 100) : 0;
    const recPer1000 = totalDep > 0 ? Math.min(1000, 1000 - Math.round((deficit / totalDep) * 1000)) : 0;
    const defPer1000 = Math.max(0, 1000 - recPer1000);

    document.getElementById('kpi-depenses').textContent = `${fmtInt.format(Math.round(totalDep / 1e9))} Md€`;
    document.getElementById('kpi-depenses-label').textContent = 'Spese';
    document.getElementById('kpi-recettes').textContent = `${fmtInt.format(Math.round(totalRec / 1e9))} Md€`;
    document.getElementById('kpi-recettes-label').textContent = 'Entrate';
    document.getElementById('kpi-solde').textContent =
      solde >= 0 ? `+${fmt1.format(solde / 1e9)} Md€` : `-${fmt1.format(deficit / 1e9)} Md€`;
    document.getElementById('kpi-solde-label').textContent = solde >= 0 ? 'Avanzo' : 'Indebitamento';

    document.getElementById('rule-1000-bar').innerHTML =
      deficit > 0
        ? `Regola dei 1.000 € : su <strong>1.000 €</strong>&nbsp;di spesa pubblica, <strong>${fmtInt.format(recPer1000)} €</strong>&nbsp;provengono dalle entrate e <strong>${fmtInt.format(defPer1000)} €</strong>&nbsp;da nuovo debito (${pctCredit}%)`
        : `Equilibrio : le entrate coprono il <strong>100%</strong>&nbsp;delle spese su questo perimetro.`;

    document.getElementById('hero-mobile-text').textContent = `${SCOPES[currentScope].label} (${selectedYear})`;
    document.getElementById('hero-mobile-badge').textContent = deficit > 0 ? `${pctCredit}% a debito` : 'In equilibrio';
  }

  document.getElementById('hero-subtitle').innerHTML = `<span>${escapeHtml(SCOPES[currentScope].subtitle)}</span>`;
}

/* ==========================================
   SPECCHIO & FILTRI
   ========================================== */
function getSortedMissions() {
  return [...currentData.missionsData.missions].sort((a, b) => getMissionAmount(b) - getMissionAmount(a));
}

function getFilteredMissions(sorted) {
  const q = normalizeText(missionQuery.trim());
  return sorted.filter((m) => {
    if (q && !normalizeText(m.name).includes(q)) return false;
    const valMde = getMissionAmount(m) / 1e9;
    if (amountFilter === 'gt50' && valMde < 50) return false;
    if (amountFilter === '15to50' && (valMde < 15 || valMde >= 50)) return false;
    if (amountFilter === 'lt15' && valMde >= 15) return false;
    return true;
  });
}

function buildMissionsRowsHtml(sorted) {
  const totalDep = currentData.missionsData.totals[selectedYear] || 0;
  const maxVal = Math.max(...sorted.map((m) => getMissionAmount(m)), 1);
  const defaultLimit = window.innerWidth <= 768 ? 5 : 4;
  const isFiltering = exploreMissions || missionQuery.trim() !== '' || amountFilter !== 'all';
  const list = isFiltering ? getFilteredMissions(sorted) : sorted.slice(0, defaultLimit);

  if (!list.length) return `<div class="missions-empty">Nessuna voce corrisponde al filtro.</div>`;

  return list
    .map((m) => {
      const rank = sorted.indexOf(m) + 1;
      const val = getMissionAmount(m);
      const pct = totalDep > 0 ? fmt1.format((val / totalDep) * 100) : '0,0';
      const isSel = selectedItem?.type === 'mission' && selectedItem.name === m.name;
      return `
        <div role="button" tabindex="0" class="budget-row ${isSel ? 'selected-cand' : ''}" data-mission="${escapeHtml(m.name)}">
          <div class="rank-num">#${rank}</div>
          <div class="cand-info">
            <span class="budget-name">${escapeHtml(m.name)}</span>
            <span class="budget-sub">${pct}% del totale</span>
          </div>
          <div class="poll-track">
            <div class="poll-fill" style="width:${(val / maxVal) * 100}%; background:${getMissionColor(m.name)};"></div>
          </div>
          <div class="poll-pct">${escapeHtml(formatMoney(val, totalDep))}</div>
        </div>
      `;
    })
    .join('');
}

function renderCockpit() {
  if (!currentData) return;
  renderYearSelector();
  renderHero();

  const scopeMeta = SCOPES[currentScope];
  const { missionsData, recettesData } = currentData;
  const totalDep = missionsData.totals[selectedYear] || 0;
  const totalRec = recettesData.total || 0;
  const deficit = currentScope === 'coesione' ? 0 : Math.max(0, totalDep - totalRec);

  const sorted = getSortedMissions();
  if (!selectedItem && sorted.length) selectedItem = { type: 'mission', name: sorted[0].name };

  const maxRec = Math.max(...recettesData.families.map((f) => f.amount), deficit, 1);
  const defaultLimit = window.innerWidth <= 768 ? 5 : 4;
  const isScroll = exploreMissions || missionQuery.trim() !== '' || amountFilter !== 'all';

  budgetContainer.innerHTML = `
    <div class="polls-stack">
      <!-- ENTRATE -->
      <div class="glass-card poll-hero-card" id="card-recettes">
        <div class="poll-carousel-head">
          <div>
            <span class="poll-tour-badge badge-recette">${escapeHtml(scopeMeta.recBadge)}</span>
            <h3 class="poll-tour-title">Da dove arrivano le risorse?</h3>
            <div class="poll-subtitle">
              <span>Totale : <strong>${fmt1.format(totalRec / 1e9)} Md€</strong></span>
              <span>•</span>
              <span>${escapeHtml(scopeMeta.recSubtitle)}</span>
            </div>
          </div>
        </div>

        <div class="top5-list">
          ${recettesData.families
            .map((fam, idx) => {
              const isSel = selectedItem?.type === 'recette' && selectedItem.name === fam.name;
              const pct = totalDep > 0 ? fmt1.format((fam.amount / totalDep) * 100) : '0,0';
              return `
                <div role="button" tabindex="0" class="budget-row ${isSel ? 'selected-cand' : ''}" data-recette="${escapeHtml(fam.name)}">
                  <div class="rank-num">#${idx + 1}</div>
                  <div class="cand-info">
                    <span class="budget-name">${escapeHtml(fam.name)}</span>
                    <span class="budget-sub">${pct}% del fabbisogno</span>
                  </div>
                  <div class="poll-track">
                    <div class="poll-fill" style="width:${(fam.amount / maxRec) * 100}%; background:#10b981;"></div>
                  </div>
                  <div class="poll-pct">${escapeHtml(formatMoney(fam.amount, totalDep))}</div>
                </div>
              `;
            })
            .join('')}

          ${
            deficit > 0
              ? `
                <div class="budget-row deficit-row">
                  <div class="rank-num" style="background:rgba(239,68,68,0.2);color:#f87171;">!</div>
                  <div class="cand-info">
                    <span class="budget-name" style="color:#f87171;">Indebitamento netto (Nuovo debito)</span>
                    <span class="budget-sub">Disavanzo Spese − Entrate</span>
                  </div>
                  <div class="poll-track">
                    <div class="poll-fill" style="width:${(deficit / maxRec) * 100}%; background:#ef4444;"></div>
                  </div>
                  <div class="poll-pct" style="color:#f87171;">${escapeHtml(formatMoney(deficit, totalDep))}</div>
                </div>
              `
              : ''
          }
        </div>
      </div>

      <!-- SPESE + FOCUS -->
      <div class="polls-right-col">
        <div class="glass-card poll-hero-card" id="card-depenses">
          <div class="poll-carousel-head" style="flex-direction:row; justify-content:space-between; align-items:flex-end; flex-wrap:wrap;">
            <div>
              <span class="poll-tour-badge badge-depense">${escapeHtml(scopeMeta.depBadge)} • ${selectedYear}</span>
              <h3 class="poll-tour-title">${escapeHtml(scopeMeta.depTitle)}</h3>
              <div class="poll-subtitle">
                <span>Totale : <strong>${fmt1.format(totalDep / 1e9)} Md€</strong></span>
                <span>•</span>
                <span>${sorted.length} voci principali</span>
              </div>
            </div>

            <button class="action-btn" id="toggle-explore-missions">
              ${exploreMissions ? `✕ Riduci a Top ${defaultLimit}` : `🔍 Esplora (${sorted.length})`}
            </button>
          </div>

          ${
            exploreMissions
              ? `
                <div class="missions-filter-bar">
                  <div class="missions-search-wrap">
                    <span class="missions-search-ico">🔍</span>
                    <input type="text" id="mission-search-input" placeholder="Filtra (es. Sanità, Debito, Pensioni...)" value="${escapeHtml(missionQuery)}" autocomplete="off" />
                  </div>
                  <div class="amount-pills">
                    <button type="button" class="amount-pill ${amountFilter === 'all' ? 'active' : ''}" data-amount-filter="all">Tutte</button>
                    <button type="button" class="amount-pill ${amountFilter === 'gt50' ? 'active' : ''}" data-amount-filter="gt50">&gt; 50 Md€</button>
                    <button type="button" class="amount-pill ${amountFilter === '15to50' ? 'active' : ''}" data-amount-filter="15to50">15 – 50 Md€</button>
                    <button type="button" class="amount-pill ${amountFilter === 'lt15' ? 'active' : ''}" data-amount-filter="lt15">&lt; 15 Md€</button>
                  </div>
                </div>
              `
              : ''
          }

          <div class="top5-list ${isScroll ? 'missions-list-scroll' : ''}" id="missions-list">
            ${buildMissionsRowsHtml(sorted)}
          </div>
        </div>

        <div class="glass-card candidate-focus-card" id="budget-focus-card"></div>
      </div>
    </div>
  `;

  bindCockpitEvents();
  renderFocusPanel();
}

function renderFocusPanel() {
  const focusEl = document.getElementById('budget-focus-card');
  if (!focusEl || !selectedItem) return;
  focusEl.innerHTML = buildFocusHtml(selectedItem);
}

function buildFocusHtml(item) {
  const totalDep = currentData.missionsData.totals[selectedYear] || 0;
  if (item.type === 'recette') {
    const fam = currentData.recettesData.families.find((f) => f.name === item.name);
    if (!fam) return '';
    return `
      <div>
        <span class="focus-kicker-pill badge-recette">Dettaglio Entrata</span>
        <h3 class="focus-name">${escapeHtml(fam.name)}</h3>
        <div class="focus-hint">Importo: <strong>${fmt1.format(fam.amount / 1e9)} Md€</strong></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:0.35rem;">
        ${fam.details
          .map(
            (d) => `
              <div class="focus-stat-box" style="padding:0.45rem 0.8rem;flex-direction:row;justify-content:space-between;align-items:center;">
                <span style="font-size:0.78rem;font-weight:600;">${escapeHtml(d.name)}</span>
                <span style="font-family:var(--font-mono);font-size:0.84rem;font-weight:700;color:#34d399;">${escapeHtml(formatMoney(d.amount, totalDep))}</span>
              </div>
            `
          )
          .join('')}
      </div>
    `;
  }

  const m = currentData.missionsData.missions.find((x) => x.name === item.name);
  if (!m) return '';
  const val = getMissionAmount(m);
  const subs = m.programmes || m.subFunctions || [];
  const pct = totalDep > 0 ? fmt1.format((val / totalDep) * 100) : '0,0';

  return `
    <div>
      <span class="focus-kicker-pill badge-depense">Dettaglio Voce (${selectedYear})</span>
      <h3 class="focus-name">${escapeHtml(m.name)}</h3>
      <div class="focus-hint">Incidenza sul perimetro: <strong>${pct}%</strong></div>
    </div>
    <div class="focus-stats-grid">
      <div class="focus-stat-box">
        <span class="focus-stat-label">Importo (${selectedYear})</span>
        <span class="focus-stat-score">${escapeHtml(formatMoney(val, totalDep))}</span>
      </div>
      <div class="focus-stat-box">
        <span class="focus-stat-label">Sottovoci / Programmi</span>
        <span class="focus-stat-score">${subs.length}</span>
      </div>
    </div>
    ${
      subs.length
        ? `<div style="display:flex;flex-direction:column;gap:0.35rem;">
            ${subs
              .slice(0, 4)
              .map(
                (s) => `
                  <div class="focus-stat-box" style="padding:0.45rem 0.8rem;flex-direction:row;justify-content:space-between;align-items:center;">
                    <span style="font-size:0.78rem;font-weight:600;">${escapeHtml(s.name)}</span>
                    <span style="font-family:var(--font-mono);font-size:0.84rem;font-weight:700;">${escapeHtml(formatMoney(getMissionAmount(s), totalDep))}</span>
                  </div>
                `
              )
              .join('')}
          </div>`
        : ''
    }
  `;
}

function bindCockpitEvents() {
  budgetContainer.querySelectorAll('[data-mission], [data-recette]').forEach((row) => {
    row.addEventListener('click', () => {
      if (row.dataset.mission) selectedItem = { type: 'mission', name: row.dataset.mission };
      if (row.dataset.recette) selectedItem = { type: 'recette', name: row.dataset.recette };
      if (window.innerWidth <= 768) {
        openDrawer(selectedItem.type, selectedItem.name);
      } else {
        renderCockpit();
      }
    });
  });

  document.getElementById('toggle-explore-missions')?.addEventListener('click', () => {
    exploreMissions = !exploreMissions;
    if (!exploreMissions) { missionQuery = ''; amountFilter = 'all'; }
    renderCockpit();
  });

  document.getElementById('mission-search-input')?.addEventListener('input', (e) => {
    missionQuery = e.target.value;
    const listEl = document.getElementById('missions-list');
    if (listEl) listEl.innerHTML = buildMissionsRowsHtml(getSortedMissions());
  });

  budgetContainer.querySelectorAll('[data-amount-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      amountFilter = btn.dataset.amountFilter;
      renderCockpit();
    });
  });
}

/* ==========================================
   DRAWER LATERALE (GLOSSARIO, FONTI, ABOUT)
   ========================================== */
const drawer = document.getElementById('drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const drawerKicker = document.getElementById('drawer-kicker');
const drawerTitle = document.getElementById('drawer-title');
const drawerBody = document.getElementById('drawer-body');

function openDrawer(tab, param = null) {
  if (tab === 'lexique') {
    drawerKicker.textContent = 'Guida rapida';
    drawerTitle.textContent = 'Glossario dei conti pubblici';
    drawerBody.innerHTML = `
      <div class="glass-card" style="padding:1.25rem;">
        <h3 style="font-family:var(--font-serif);margin-bottom:0.4rem;">Bilancio dello Stato vs Amministrazioni Pubbliche (AP)</h3>
        <p style="color:var(--text-muted);font-size:0.9rem;line-height:1.55;">
          Il <strong>Bilancio dello Stato (MEF)</strong> registra entrate e spese dell'amministrazione centrale (compresi i trasferimenti a Regioni, Comuni e INPS). Il conto delle <strong>Amministrazioni Pubbliche (ISTAT/Eurostat S13)</strong> consolida invece Stato, Enti locali e Previdenza eliminando i trasferimenti interni, per mostrare la spesa pubblica complessiva reale.
        </p>
      </div>
      <div class="glass-card" style="padding:1.25rem;">
        <h3 style="font-family:var(--font-serif);margin-bottom:0.4rem;">Saldo primario e Indebitamento netto</h3>
        <p style="color:var(--text-muted);font-size:0.9rem;line-height:1.55;">
          Il <strong>saldo primario</strong> è la differenza tra entrate e spese al netto degli interessi sul debito pubblico. L'<strong>indebitamento netto</strong> (deficit) include invece anche la spesa per interessi e misura quanto nuovo debito occorre emettere nell'anno.
        </p>
      </div>
      <div class="glass-card" style="padding:1.25rem;">
        <h3 style="font-family:var(--font-serif);margin-bottom:0.4rem;">Fondi Europei e Coesione 2021-2027</h3>
        <p style="color:var(--text-muted);font-size:0.9rem;line-height:1.55;">
          I dati <strong>OpenCoesione</strong> distinguono tra <em>risorse programmate</em> (FESR, FSE+, JTF + cofinanziamento nazionale) e <em>pagamenti effettivi</em> già erogati sui progetti sul territorio.
        </p>
      </div>
    `;
  } else if (tab === 'api') {
    drawerKicker.textContent = 'Trasparenza & Open Data';
    drawerTitle.textContent = 'Fonti su dati.gov.it';
    const { mef, istat, opencoesione } = ITALIA_CONFIG.sources;
    drawerBody.innerHTML = `
      <div class="glass-card" style="padding:1.25rem;display:flex;flex-direction:column;gap:0.6rem;">
        <h3 style="font-family:var(--font-serif);">Architettura 100% statica &amp; JSON pre-aggregati</h3>
        <p style="color:var(--text-muted);font-size:0.88rem;line-height:1.55;">
          Per garantire prestazioni istantanee, privacy assoluta (zero cookie/tracker) e sobrietà digitale (&lt; 180 Ko), l'app legge file JSON compatti in <code>/data/</code> aggiornati automaticamente via GitHub Actions dai cataloghi ufficiali su <strong>dati.gov.it</strong>.
        </p>
      </div>
      <div class="glass-card" style="padding:1.25rem;display:flex;flex-direction:column;gap:0.55rem;">
        <strong>🏛️ ${escapeHtml(mef.label)}</strong>
        <p style="color:var(--text-muted);font-size:0.84rem;">File locale: <code>data/bilancio_mef.json</code></p>
        <a href="${mef.datiGovUrl}" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none;width:fit-content;">Scheda su dati.gov.it ↗</a>
      </div>
      <div class="glass-card" style="padding:1.25rem;display:flex;flex-direction:column;gap:0.55rem;">
        <strong>📊 ${escapeHtml(istat.label)}</strong>
        <p style="color:var(--text-muted);font-size:0.84rem;">File locale: <code>data/conti_ap_istat.json</code></p>
        <a href="${istat.datiGovUrl}" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none;width:fit-content;">Scheda su dati.gov.it ↗</a>
      </div>
      <div class="glass-card" style="padding:1.25rem;display:flex;flex-direction:column;gap:0.55rem;">
        <strong>🇪🇺 ${escapeHtml(opencoesione.label)}</strong>
        <p style="color:var(--text-muted);font-size:0.84rem;">File locale: <code>data/coesione_2021_2027.json</code> • API REST: <code>${opencoesione.apiUrl}</code></p>
        <a href="${opencoesione.datiGovUrl}" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none;width:fit-content;">Scheda su dati.gov.it ↗</a>
      </div>
    `;
  } else if (tab === 'about') {
    const { mef, istat, opencoesione } = ITALIA_CONFIG.sources;

    drawerKicker.textContent = 'Trasparenza & Open Source';
    drawerTitle.textContent = 'Informazioni & Note legali';
    drawerBody.innerHTML = `
      <div class="glass-card" style="padding:1.4rem; display:flex; flex-direction:column; gap:0.75rem;">
        <h3 style="font-family:var(--font-serif); font-size:1.25rem;">Progetto civico &amp; Open Source</h3>
        <p style="color:var(--text-muted); font-size:0.9rem; line-height:1.55;">
          <strong>MEF per Tutti</strong> è un osservatorio indipendente, gratuito e senza pubblicità nato per rendere leggibili i conti pubblici italiani (Amministrazioni Pubbliche, Bilancio dello Stato, Previdenza e Fondi UE).
          Il codice sorgente è aperto, verificabile e riutilizzabile sotto <strong>licenza MIT</strong>, con architettura 100% statica ad alta efficienza (<strong>Classe A EcoIndex</strong>, &lt; 180 Ko).
        </p>
        <p style="color:var(--text-muted); font-size:0.84rem; line-height:1.5; padding:0.65rem 0.85rem; border-radius:10px; background:rgba(255,255,255,0.04); border:1px solid var(--border);">
          <strong>Disclaimer:</strong> Progetto civico indipendente e non ufficiale. Non affiliato né approvato dal Ministero dell'Economia e delle Finanze (MEF) o dalla Presidenza del Consiglio dei Ministri.
        </p>
        <div style="display:flex; flex-wrap:wrap; gap:0.6rem; margin-top:0.25rem;">
          <a href="https://github.com/gvincenzi/mef-per-tutti" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none; flex:0 1 auto;">
            💻 Codice sorgente su GitHub ↗
          </a>
          <a href="https://dati.gov.it/" target="_blank" rel="noopener" class="action-btn" style="text-decoration:none; flex:0 1 auto;">
            🏛️ Catalogo nazionale dati.gov.it ↗
          </a>
        </div>
      </div>

      <div class="glass-card" style="padding:1.4rem; display:flex; flex-direction:column; gap:0.65rem;">
        <h3 style="font-family:var(--font-serif); font-size:1.25rem;">Fonti dei dati (Open Data)</h3>
        <p style="color:var(--text-muted); font-size:0.9rem; line-height:1.55;">
          <strong>Nota metodologica:</strong> la scheda <em>Bilancio dello Stato</em> utilizza i dati per Missione e Programma del MEF / Ragioneria Generale dello Stato. Le schede <em>Amministrazioni Pubbliche (AP)</em> e <em>Previdenza e Assistenza</em> utilizzano i conti nazionali consolidati ISTAT / Eurostat (senza doppi conteggi tra enti). La scheda <em>Fondi UE &amp; Coesione</em> confronta risorse programmate e pagamenti effettivi.
        </p>
        <ul style="color:var(--text-muted); font-size:0.88rem; line-height:1.65; padding-left:1.15rem;">
          <li>
            <strong>Bilancio dello Stato (MEF / RGS):</strong> Rendiconto, Assestato e Legge di Bilancio su
            <a href="${escapeHtml(mef.datiGovUrl)}" target="_blank" rel="noopener" style="color:#60a5fa;">dati.gov.it</a>
            e <a href="${escapeHtml(mef.portalUrl)}" target="_blank" rel="noopener" style="color:#60a5fa;">BDAP Open Data</a>.
          </li>
          <li>
            <strong>Amministrazioni Pubbliche &amp; Previdenza:</strong> Conti economici <code>gov_10a_main</code> e <code>gov_10a_exp</code> (ISTAT) via
            <a href="${escapeHtml(istat.datiGovUrl)}" target="_blank" rel="noopener" style="color:#60a5fa;">dati.gov.it</a>
            ed <a href="${escapeHtml(istat.portalUrl)}" target="_blank" rel="noopener" style="color:#60a5fa;">Eurostat</a>.
          </li>
          <li>
            <strong>Fondi UE &amp; Coesione 2021-2027:</strong> Dataset <em>PCM - OpenCoesione</em> su
            <a href="${escapeHtml(opencoesione.datiGovUrl)}" target="_blank" rel="noopener" style="color:#60a5fa;">dati.gov.it</a>
            e <a href="${escapeHtml(opencoesione.portalUrl)}" target="_blank" rel="noopener" style="color:#60a5fa;">opencoesione.gov.it</a>.
          </li>
        </ul>
      </div>

      <div class="glass-card" style="padding:1.4rem; display:flex; flex-direction:column; gap:0.6rem;">
        <h3 style="font-family:var(--font-serif); font-size:1.25rem;">Autore, Licenza &amp; Privacy</h3>
        <p style="color:var(--text-muted); font-size:0.88rem; line-height:1.55;">
          Ideato e sviluppato da <a href="https://gvincenzi.github.io/" target="_blank" rel="noopener" style="color:#60a5fa; font-weight:700; text-decoration:none;">Giuseppe Vincenzi ↗</a> • Licenza <strong>MIT</strong>.<br />
          <strong>Privacy assoluta:</strong> questo sito non utilizza alcun database, strumento di tracciamento, cookie di profilazione o CDN esterno. Le preferenze (tema chiaro/scuro) e la cache dei dati (TTL 24h) restano salvate esclusivamente nel <code>localStorage</code> del tuo browser.
        </p>
      </div>
    `;
  } else if ((tab === 'mission' || tab === 'recette') && param) {
    drawerKicker.textContent = tab === 'mission' ? 'Dettaglio Spesa' : 'Dettaglio Entrata';
    drawerTitle.textContent = param;
    drawerBody.innerHTML = buildFocusHtml({ type: tab, name: param });
  }

  drawer.classList.add('open');
  drawerBackdrop.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeDrawer() {
  drawer.classList.remove('open');
  drawerBackdrop.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

/* ==========================================
   INIZIALIZZAZIONE
   ========================================== */
document.querySelectorAll('[data-unit]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-unit]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedUnit = btn.dataset.unit;
    renderCockpit();
  });
});

document.querySelectorAll('[data-drawer]').forEach((btn) => {
  btn.addEventListener('click', () => openDrawer(btn.dataset.drawer));
});

document.getElementById('drawer-close').addEventListener('click', closeDrawer);
drawerBackdrop.addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

document.getElementById('refresh-btn').addEventListener('click', () => {
  storage.clearCache();
  loadCurrentScope();
});

async function loadCurrentScope() {
  budgetContainer.innerHTML = `<div class="skeleton" style="height:440px"></div>`;
  try {
    if (currentScope === 'bilancio') currentData = await loadBilancioMef();
    else if (currentScope === 'ap') currentData = await loadContiIstat('S13');
    else if (currentScope === 'previdenza') currentData = await loadContiIstat('S1314');
    else if (currentScope === 'coesione') currentData = await loadCoesione();

    selectedYear = currentData.defaultYear;
    renderCockpit();
  } catch (err) {
    budgetContainer.innerHTML = `<div class="glass-card" style="padding:2rem;color:var(--rouge)">Errore caricamento dati: ${escapeHtml(err.message)}</div>`;
  }
}

/* ==========================================
   CONDIVISIONE INTELLIGENTE
   ========================================== */
const SHARE_URL = 'https://gvincenzi.github.io/mef-per-tutti/';
const shareTriggerBtn = document.getElementById('share-trigger-btn');
const sharePopover = document.getElementById('share-popover');
const shareCopyBtn = document.getElementById('share-copy-btn');
const shareCopyLabel = document.getElementById('share-copy-label');

function getSharePayload() {
  const totalVal = currentData?.missionsData?.totals?.[selectedYear];
  const totalDep = totalVal
    ? `${fmtInt.format(Math.round(totalVal / 1e9))} Md€`
    : '1.122 Md€';

  return {
    title: 'MEF per Tutti — Osservatorio sui conti pubblici italiani',
    text: `Dove vanno i soldi pubblici? Esplora in diretta i ${totalDep} (${SCOPES[currentScope].label}) e le entrate pubbliche su MEF per Tutti`,
    url: SHARE_URL,
  };
}

function closeSharePopover() {
  if (!sharePopover) return;
  sharePopover.classList.remove('open');
  sharePopover.setAttribute('aria-hidden', 'true');
}

if (shareTriggerBtn && sharePopover) {
  shareTriggerBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const payload = getSharePayload();

    if (window.innerWidth <= 768 && navigator.share) {
      try {
        await navigator.share(payload);
      } catch {
        // Annullato dall'utente
      }
      return;
    }

    document.getElementById('share-x').href =
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(payload.text)}&url=${encodeURIComponent(payload.url)}`;
    document.getElementById('share-linkedin').href =
      `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(`${payload.text} ${payload.url}`)}`;
    document.getElementById('share-whatsapp').href =
      `https://wa.me/?text=${encodeURIComponent(`${payload.text} ${payload.url}`)}`;

    const isOpen = sharePopover.classList.toggle('open');
    sharePopover.setAttribute('aria-hidden', String(!isOpen));
  });

  shareCopyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      shareCopyLabel.textContent = '✓ Link copiato!';
      setTimeout(() => {
        shareCopyLabel.textContent = 'Copia collegamento';
        closeSharePopover();
      }, 1400);
    } catch {
      window.prompt('Copia il collegamento:', SHARE_URL);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.share-wrap')) closeSharePopover();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSharePopover();
  });
}


initTheme();
initScopeSelector();
loadCurrentScope();
