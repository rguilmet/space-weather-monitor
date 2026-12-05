import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { APP_VERSION, MODULE_MANIFEST } from '../src/config/swm-config.js';
import { safeStorage } from '../src/utils/storage.js';

function collectJsFiles(dir, baseDir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectJsFiles(full, baseDir));
    } else if (entry.name.endsWith('.js')) {
      out.push(full.slice(baseDir.length + 1).replaceAll('\\', '/'));
    }
  }
  return out;
}

describe('Plan 4 Wave B (v8.14.0): Service Worker Key Scrub, Manifest Sync & Test Setup', () => {
  it('public/sw.js strips sensitive api_key params from API cache keys while sending the real request over network', async () => {
    const swSource = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    const listeners = {};
    const store = new Map();
    const mockCache = {
      put: async (key, val) => store.set(typeof key === 'string' ? key : key.url, val),
      match: async (key) => store.get(typeof key === 'string' ? key : key.url),
      addAll: async () => {},
    };
    const mockCaches = {
      open: async () => mockCache,
      keys: async () => [],
      delete: async () => true,
      match: async (key) => store.get(typeof key === 'string' ? key : key.url),
    };
    const mockSelf = {
      location: { origin: 'https://example.test' },
      addEventListener: (type, fn) => {
        listeners[type] = fn;
      },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    };

    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        bodyUsed: false,
        clone() {
          return { ok: true, status: 200, source: 'cached-cme' };
        },
      })
      .mockRejectedValueOnce(new Error('offline'));

    const registerSw = new Function('self', 'caches', 'fetch', swSource);
    registerSw(mockSelf, mockCaches, mockFetch);

    let firstPromise;
    listeners.fetch({
      request: {
        method: 'GET',
        url: 'https://api.nasa.gov/DONKI/CME?startDate=2026-12-01&endDate=2026-12-05&api_key=TEST_SECRET_KEY_123',
      },
      respondWith: (p) => {
        firstPromise = p;
      },
    });
    await firstPromise;
    await new Promise((r) => setTimeout(r, 0));

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0].url).toContain('api_key=TEST_SECRET_KEY_123');

    const storedKeys = [...store.keys()];
    expect(storedKeys).toEqual(['https://api.nasa.gov/DONKI/CME?startDate=2026-12-01&endDate=2026-12-05']);
    expect(storedKeys.join('|')).not.toContain('api_key');
    expect(storedKeys.join('|')).not.toContain('TEST_SECRET_KEY_123');

    let offlinePromise;
    listeners.fetch({
      request: {
        method: 'GET',
        url: 'https://api.nasa.gov/DONKI/CME?startDate=2026-12-01&endDate=2026-12-05&api_key=DEMO_KEY',
      },
      respondWith: (p) => {
        offlinePromise = p;
      },
    });
    const offlineCached = await offlinePromise;
    expect(offlineCached).toEqual({ ok: true, status: 200, source: 'cached-cme' });
  });

  it('MODULE_MANIFEST covers every JS module under src/ cleanly at APP_VERSION', () => {
    const repoRoot = process.cwd();
    const srcFiles = collectJsFiles(resolve(repoRoot, 'src'), repoRoot).sort();
    const manifestFiles = MODULE_MANIFEST.map((m) => m.file);
    const manifestKeys = MODULE_MANIFEST.map((m) => m.key);

    expect(new Set(manifestFiles).size).toBe(manifestFiles.length);
    expect(new Set(manifestKeys).size).toBe(manifestKeys.length);

    for (const relPath of srcFiles) {
      if (relPath === 'src/main.js') {
        expect(manifestFiles).toContain('index.html + src/main.js');
      } else {
        expect(manifestFiles).toContain(relPath);
      }
    }

    for (const entry of MODULE_MANIFEST) {
      expect(entry.version).toBe(APP_VERSION);
    }
  });

  it('safeStorage persists and clears values in jsdom tests without warnings', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(safeStorage.setJson('swm_test_key', { ok: true, cadence: '15m' })).toBe(true);
    expect(safeStorage.getJson('swm_test_key')).toEqual({ ok: true, cadence: '15m' });
    expect(safeStorage.remove('swm_test_key')).toBe(true);
    expect(safeStorage.getJson('swm_test_key', null)).toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
