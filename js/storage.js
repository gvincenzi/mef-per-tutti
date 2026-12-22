// js/storage.js
const PREFIX = 'mpt_';

export const storage = {
  setCache(key, data, ttlMinutes = 1440) {
    const record = { data, expiry: Date.now() + ttlMinutes * 60 * 1000 };
    try {
      localStorage.setItem(`${PREFIX}cache_${key}`, JSON.stringify(record));
    } catch (e) {
      console.warn('localStorage non disponibile:', e);
    }
  },
  getCache(key) {
    const raw = localStorage.getItem(`${PREFIX}cache_${key}`);
    if (!raw) return null;
    try {
      const record = JSON.parse(raw);
      if (Date.now() > record.expiry) {
        localStorage.removeItem(`${PREFIX}cache_${key}`);
        return null;
      }
      return record.data;
    } catch {
      return null;
    }
  },
  clearCache() {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`${PREFIX}cache_`))
      .forEach((k) => localStorage.removeItem(k));
  },
};
