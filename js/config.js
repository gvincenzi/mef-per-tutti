// js/config.js
export const ITALIA_CONFIG = {
  dataPaths: {
    bilancio: './data/bilancio_mef.json',
    apIstat: './data/conti_ap_istat.json',
    coesione: './data/coesione_2021_2027.json',
  },
  sources: {
    mef: {
      org: 'ministero-dell-economia-e-delle-finanze',
      label: 'Ministero dell’Economia e delle Finanze (MEF / RGS)',
      datiGovUrl: 'https://dati.gov.it/view-dataset/dataset?id=ministero-dell-economia-e-delle-finanze',
      portalUrl: 'https://bdap-opendata.rgs.mef.gov.it/',
    },
    istat: {
      org: 'istituto-nazionale-di-statistica-istat',
      label: 'ISTAT / Eurostat (Conti nazionali S13 & S1314)',
      datiGovUrl: 'https://dati.gov.it/view-dataset/dataset?id=istituto-nazionale-di-statistica-istat',
      portalUrl: 'https://ec.europa.eu/eurostat/databrowser/view/gov_10a_exp/',
    },
    opencoesione: {
      org: 'pcm-opencoesione',
      label: 'Presidenza del Consiglio dei Ministri — OpenCoesione',
      datiGovUrl: 'https://dati.gov.it/view-dataset/dataset?id=pcm-opencoesione',
      apiUrl: 'https://opencoesione.gov.it/api/',
      portalUrl: 'https://opencoesione.gov.it/it/dati/',
    },
  },
};
