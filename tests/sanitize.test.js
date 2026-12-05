import { describe, expect, it } from 'vitest';
import { escapeHtml, safeExternalUrl, sanitizeCsvCell } from '../src/utils/sanitize.js';

describe('sanitize utilities', () => {
  it('escapes HTML meta-characters safely', () => {
    expect(escapeHtml('<script>alert("xss")</script> & \'test\'')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;'
    );
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('enforces protocol allowlist in safeExternalUrl', () => {
    expect(safeExternalUrl('https://kauai.ccmc.gsfc.nasa.gov/DONKI/view/CME/123')).toBe(
      'https://kauai.ccmc.gsfc.nasa.gov/DONKI/view/CME/123'
    );
    expect(safeExternalUrl('javascript:alert(1)')).toBe('#');
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe('#');
    expect(safeExternalUrl('http://192.168.1.50/data.json')).toBe('#');
    expect(safeExternalUrl('http://192.168.1.50/data.json', { allowHttp: true })).toBe(
      'http://192.168.1.50/data.json'
    );
  });

  it('neutralizes CSV formula prefixes on strings while preserving negative floats', () => {
    expect(sanitizeCsvCell(-12.5)).toBe('-12.5');
    expect(sanitizeCsvCell(0)).toBe('0');
    expect(sanitizeCsvCell('=CMD|" /C calc"!A0')).toBe('"\'=CMD|"" /C calc""!A0"');
    expect(sanitizeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(sanitizeCsvCell('-cmd')).toBe('"\'-cmd"');
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
    expect(sanitizeCsvCell('LIVE')).toBe('"LIVE"');
  });
});
