/**
 * Safe persistence wrapper for restricted/stateless browser environments.
 */
export const safeStorage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      console.warn(`[Storage] Read blocked for ${key}`, e);
      return null;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem(key, String(val));
      return true;
    } catch (e) {
      console.warn(`[Storage] Write blocked for ${key}`, e);
      return false;
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (e) {
      console.warn(`[Storage] Remove blocked for ${key}`, e);
      return false;
    }
  },
  getJson(key, fallback = null) {
    const raw = this.get(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  setJson(key, value) {
    try {
      return this.set(key, JSON.stringify(value));
    } catch {
      return false;
    }
  },
};
