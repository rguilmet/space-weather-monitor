import { parseUtcTimestamp } from '../utils/time.js';

export const KP_SLOT_MS = 3 * 3600000;

const MONTH_INDEX = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

export function parseKp3DayForecastText(text) {
  if (typeof text !== 'string' || !text.trim()) return [];

  const issuedMatch = text.match(/:Issued:\s*(\d{4})\s+([A-Za-z]{3})\s+(\d{1,2})/i);
  if (!issuedMatch) return [];
  const issuedYear = parseInt(issuedMatch[1], 10);
  const issuedMonth = MONTH_INDEX[issuedMatch[2].toLowerCase()];
  if (!Number.isFinite(issuedYear) || issuedMonth === undefined) return [];

  const lines = text.split(/\r?\n/);
  const headingIdx = lines.findIndex((ln) => /NOAA Kp index forecast/i.test(ln));
  if (headingIdx === -1) return [];

  let headerIdx = -1;
  const colDates = [];
  for (let i = headingIdx + 1; i < lines.length; i++) {
    const ln = lines[i].trim();
    if (!ln) continue;
    const matches = [...ln.matchAll(/([A-Za-z]{3})\s+(\d{1,2})/g)];
    if (matches.length > 0) {
      headerIdx = i;
      for (const m of matches) {
        const colMonth = MONTH_INDEX[m[1].toLowerCase()];
        const colDay = parseInt(m[2], 10);
        if (colMonth === undefined || !Number.isFinite(colDay)) continue;
        let colYear = issuedYear;
        if (issuedMonth >= 10 && colMonth <= 1) colYear = issuedYear + 1;
        else if (issuedMonth <= 1 && colMonth >= 10) colYear = issuedYear - 1;
        colDates.push({ year: colYear, month: colMonth, day: colDay });
      }
      break;
    }
  }
  if (headerIdx === -1 || colDates.length === 0) return [];

  const out = [];
  let rowCount = 0;
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln.trim()) {
      if (rowCount > 0) break;
      continue;
    }
    const rowMatch = ln.match(/^\s*(\d{2})-\d{2}UT\s+(.+)$/i);
    if (!rowMatch) {
      if (rowCount > 0) break;
      continue;
    }
    const startHour = parseInt(rowMatch[1], 10);
    if (!Number.isFinite(startHour) || startHour < 0 || startHour > 21) continue;
    rowCount++;

    const valMatches = [...rowMatch[2].matchAll(/(\d+(?:\.\d+)?)(?:\s*\(G\d+\))?/gi)];
    for (let c = 0; c < Math.min(colDates.length, valMatches.length); c++) {
      const kp = parseFloat(valMatches[c][1]);
      if (!Number.isFinite(kp) || kp < 0 || kp > 9) continue;
      const col = colDates[c];
      out.push({
        time: new Date(Date.UTC(col.year, col.month, col.day, startHour, 0, 0)),
        kp,
        observed: 'predicted',
      });
    }
    if (rowCount >= 8) break;
  }

  return out.sort((a, b) => a.time.getTime() - b.time.getTime());
}

export function mergeKpGapBackfill(primaryData = [], backfillData = []) {
  const existingBuckets = new Set();
  const merged = [];
  for (const item of Array.isArray(primaryData) ? primaryData : []) {
    if (!(item?.time instanceof Date) || isNaN(item.time.getTime())) continue;
    const bucket = Math.floor(item.time.getTime() / KP_SLOT_MS) * KP_SLOT_MS;
    existingBuckets.add(bucket);
    merged.push(item);
  }
  for (const item of Array.isArray(backfillData) ? backfillData : []) {
    if (!(item?.time instanceof Date) || isNaN(item.time.getTime())) continue;
    const bucket = Math.floor(item.time.getTime() / KP_SLOT_MS) * KP_SLOT_MS;
    if (existingBuckets.has(bucket)) continue;
    existingBuckets.add(bucket);
    merged.push(item);
  }
  return merged.sort((a, b) => a.time.getTime() - b.time.getTime());
}

export function hasKpForecastGap(allData, now) {
  const buckets = new Set();
  for (const item of Array.isArray(allData) ? allData : []) {
    if (!(item?.time instanceof Date) || isNaN(item.time.getTime())) continue;
    buckets.add(Math.floor(item.time.getTime() / KP_SLOT_MS) * KP_SLOT_MS);
  }
  const baseBucket = Math.floor(now.getTime() / KP_SLOT_MS) * KP_SLOT_MS;
  for (let i = 0; i <= 16; i++) {
    if (!buckets.has(baseBucket + i * KP_SLOT_MS)) return true;
  }
  return false;
}

export function parseKpPayload(data) {
  if (!Array.isArray(data) || data.length === 0) return [];
  let parsed = [];
  if (Array.isArray(data[0])) {
    const header = data[0].map((h) => String(h).trim().toLowerCase());
    const kpIdx = header.indexOf('kp');
    const timeIdx = header.indexOf('time_tag');
    const obsIdx = header.indexOf('observed');
    if (kpIdx === -1 || timeIdx === -1) return [];
    parsed = data.slice(1).map((row) => ({
      time: parseUtcTimestamp(row[timeIdx]),
      kp: parseFloat(row[kpIdx]) || 0,
      observed: obsIdx !== -1 && row[obsIdx] ? row[obsIdx] : 'observed',
    }));
  } else if (typeof data[0] === 'object' && data[0] !== null) {
    parsed = data.map((row) => ({
      time: parseUtcTimestamp(row.time_tag),
      kp: parseFloat(row.kp) || 0,
      observed: row.observed || 'observed',
    }));
  }
  return parsed
    .filter((d) => d.time instanceof Date && !isNaN(d.time.getTime()))
    .sort((a, b) => a.time.getTime() - b.time.getTime());
}

export function calculateNightlyPeak(forecastArray, currentKp, currentTime) {
  if (!forecastArray || forecastArray.length === 0) return null;
  const now = currentTime || new Date();
  const dawn = new Date(now.getTime() + 12 * 3600000);
  const windowData = forecastArray.filter((d) => {
    const t = new Date(d.time);
    return t >= now && t <= dawn;
  });
  if (windowData.length === 0) return null;

  const maxEntry = windowData.reduce((prev, cur) => (prev.kp > cur.kp ? prev : cur));
  let label = 'PEAKING';
  if (maxEntry.kp > currentKp + 0.6) label = 'BUILDING';
  else if (maxEntry.kp < currentKp - 0.6) label = 'SUBSIDING';

  return { maxKp: maxEntry.kp, time: maxEntry.time, label };
}
