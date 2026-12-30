const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 30 December 2026, by the clock of India. */
export function longDate(iso) { if (!iso) return ''; const d = new Date(String(iso).length === 10 ? `${iso}T06:00:00Z` : iso); if (Number.isNaN(+d)) return ''; const t = new Date(+d + 330 * 60e3); return `${t.getUTCDate()} ${M[t.getUTCMonth()]} ${t.getUTCFullYear()}`; }
export const today = () => new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10);
