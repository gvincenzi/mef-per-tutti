<p align="center">
  <img src="./icon.svg" width="110" height="110" alt="Logo MEF per Tutti" />
</p>

<h1 align="center">💶 MEF per Tutti — Osservatorio sui conti pubblici italiani</h1>

<p align="center">
  Cruscotto civico (« cockpit ») 100% statico, senza database e PWA per capire in modo chiaro dove vanno i soldi pubblici in Italia (Amministrazioni Pubbliche, Bilancio dello Stato, Previdenza e Fondi UE).
</p>

<p align="center">
  <a href="https://gvincenzi.github.io/mef-per-tutti/" target="_blank">
    <strong>🌐 Accedi al sito dal vivo : gvincenzi.github.io/mef-per-tutti</strong>
  </a>
  <br />
  <a href="https://dati.gov.it/" target="_blank">
    🏛️ Dati Aperti ufficiali su dati.gov.it
  </a>
</p>

---

Progettato senza server backend né database e nel pieno rispetto della sobrietà digitale (**Classe A EcoIndex**, sotto i **180 Ko**), il progetto utilizza file JSON pre-aggregati in `/data/` generati dai dataset aperti di **MEF / RGS**, **ISTAT / Eurostat** e **PCM - OpenCoesione**, con caching client-side nel `localStorage`.

> **Disclaimer:** Progetto civico indipendente e non ufficiale. Non affiliato né approvato dal Ministero dell'Economia e delle Finanze (MEF) o dalla Presidenza del Consiglio dei Ministri.

## ✨ Funzionalità principali

- **4 perimetri in un clic**:
  - **🇮🇹 Amministrazioni Pubbliche (AP)** *(vista predefinita)*: conto economico consolidato ISTAT / Eurostat (`S13`, senza doppi conteggi tra Stato, Enti locali e Previdenza).
  - **🏛️ Bilancio dello Stato (MEF)**: spese per Missione e Programma ed entrate tributarie (Rendiconto, Assestato e Legge di Bilancio RGS).
  - **🏥 Previdenza e Assistenza** (`S1314`): pensioni, invalidità, famiglia, ammortizzatori sociali (INPS) e relativi finanziamenti.
  - **🇪🇺 Fondi UE & Coesione 2021-2027**: risorse programmate vs pagamenti effettivi per area geografica e programma (*PCM - OpenCoesione*).
- **Fascia di equilibrio & « Regola dei 1.000 € »**: mostra immediatamente spese, entrate, saldo/indebitamento e la ripartizione su base `1.000 €` (*su 1.000 € di spesa pubblica, X € provengono dalle entrate e Y € da nuovo debito*).
- **Specchio Entrate vs Spese**: passaggio istantaneo tra **Md€** e **Su 1.000 €**, con dettaglio delle singole voci fiscali (IRPEF, IVA, IRES, Accise) e dei programmi di spesa.
- **Modalità Esplorazione & Filtri**: ricerca dinamica insensibile agli accenti, filtri per fasce di importo e lista a scorrimento interno.
- **Focus interattivo**: clicca su qualsiasi riga per aprire il dettaglio di programmi, sotto-funzioni COFOG o imposte (su mobile si apre nel pannello laterale).
- **Trasparenza Open Data & Glossario**: pannello laterale con collegamento diretto alle schede su `dati.gov.it` e un glossario chiaro per i cittadini.
- **Tema Scuro / Chiaro & Mobile PWA**: interfaccia responsiva installabile su smartphone (`manifest.json`), zero cookie e zero tracker.

---

## 🛠️ Stack tecnico

- **HTML5** semantico & **PWA** (`manifest.json`)
- **CSS3 modulare** (Variabili CSS, Grid/Flexbox, Glassmorphism, `clamp()`, font di sistema)
- **JavaScript Vanilla (ES6 Modules)** — zero dipendenze, zero framework, zero CDN esterni
- **Archiviazione client**: `localStorage` con scadenza (TTL 24h)
- **Automazione**: script Python (`scripts/update_data.py`) + GitHub Actions (`.github/workflows/update-data.yml`)

---

## 📊 Fonti dei dati (Open Data su `dati.gov.it`)

- **Bilancio dello Stato** — [**Ministero dell'Economia e delle Finanze (MEF / RGS)**](https://dati.gov.it/view-dataset/dataset?id=ministero-dell-economia-e-delle-finanze) → `data/bilancio_mef.json`
- **Amministrazioni Pubbliche & Previdenza** — [**ISTAT / Eurostat**](https://dati.gov.it/view-dataset/dataset?id=istituto-nazionale-di-statistica-istat) (`gov_10a_main`, `gov_10a_exp`) → `data/conti_ap_istat.json`
- **Fondi Europei e Coesione 2021-2027** — [**PCM - OpenCoesione**](https://dati.gov.it/view-dataset/dataset?id=pcm-opencoesione) ([API REST](https://opencoesione.gov.it/api/)) → `data/coesione_2021_2027.json`

---

## 🔗 Ecosistema civico

- 🇫🇷 [**Bercy Pour Tous**](https://gvincenzi.github.io/bercy-pour-tous/) — Osservatorio gemello sulle finanze pubbliche francesi.

---

## 🚀 Avviare il progetto in locale

```bash
git clone https://github.com/gvincenzi/mef-per-tutti.git
cd mef-per-tutti
python3 -m http.server 8000
```
Apri poi `http://localhost:8000` nel tuo browser.

---

## 👤 Autore & 📄 Licenza

[**Giuseppe Vincenzi**](https://gvincenzi.github.io) — Distribuito sotto licenza **MIT**.