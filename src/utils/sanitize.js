/**
 * Escapes untrusted text before inserting into HTML sinks.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validates external URLs against an explicit protocol allowlist.
 * @param {unknown} rawUrl
 * @param {{ allowHttp?: boolean }} [options]
 * @returns {string}
 */
export function safeExternalUrl(rawUrl, { allowHttp = false } = {}) {
  if (typeof rawUrl !== 'string') return '#';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '#';
  try {
    const parsed = new URL(trimmed);
    const allowed = allowHttp ? ['https:', 'http:'] : ['https:'];
    return allowed.includes(parsed.protocol) ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

/**
 * Formats a CSV cell safely, neutralizing spreadsheet formula triggers (=, +, -, @, \t, \r)
 * on string values while preserving numeric values (including negative floats).
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text.trimStart())) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}
