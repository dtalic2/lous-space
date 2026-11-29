// Saving to the browser. If storage is unavailable the game still works; it just won't remember.
const KEY = 'hearthvale_save_v1';
const SETTINGS = 'hearthvale_settings_v1';

export function readSave() {
  try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}
export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}
export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
export function readSettings() {
  const def = { music: true, sound: true, quality: null, help: true };
  try { return { ...def, ...JSON.parse(localStorage.getItem(SETTINGS) || '{}') }; } catch { return def; }
}
export function writeSettings(s) {
  try { localStorage.setItem(SETTINGS, JSON.stringify(s)); } catch { /* ignore */ }
}

// pack the explored-map grid into a short string
export function packBits(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) if (u8[i + k]) b |= 1 << k;
    s += String.fromCharCode(b);
  }
  return btoa(s);
}
export function unpackBits(str, n) {
  const u8 = new Uint8Array(n);
  try {
    const s = atob(str);
    for (let i = 0; i < s.length; i++) {
      const b = s.charCodeAt(i);
      for (let k = 0; k < 8; k++) if (i * 8 + k < n) u8[i * 8 + k] = (b >> k) & 1;
    }
  } catch { /* ignore */ }
  return u8;
}
