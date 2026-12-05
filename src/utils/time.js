/**
 * Centralized UTC and local timezone parsing/formatting utilities.
 */

/**
 * Parses NOAA/Open-Meteo UTC timestamp strings safely without producing double-ZZ.
 * Handles Date objects, ISO-8601 with Z/offset, space-separated UTC, and naive GMT strings.
 * @param {unknown} raw
 * @returns {Date}
 */
export function parseUtcTimestamp(raw) {
  if (raw instanceof Date) return raw;
  if (typeof raw !== 'string') return new Date(NaN);
  let str = raw.trim();
  if (!str) return new Date(NaN);
  if (str.includes(' ') && !str.includes('T')) {
    str = str.replace(' ', 'T');
  }
  if (!/[zZ]$/.test(str) && !/[+-]\d{2}:?\d{2}$/.test(str)) {
    str += 'Z';
  }
  return new Date(str);
}

export function getLocalTimezoneLabel() {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(now);
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzName && !tzName.startsWith('GMT') && !tzName.startsWith('UTC')) {
      return tzName;
    }
    const match = now.toString().match(/\((.+)\)/);
    if (match && match[1]) {
      if (match[1].length > 4 && match[1].includes(' ')) {
        return match[1].split(' ').map((w) => w[0]).join('').toUpperCase();
      }
      return match[1];
    }
    return 'Local';
  } catch {
    return 'Local';
  }
}

export function formatTimeUTC(date) {
  if (!date || isNaN(date.getTime())) return 'N/A';
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    hour12: false,
  }) + ' UTC';
}

export function formatTimeLocal(date) {
  if (!date || isNaN(date.getTime())) return 'N/A';
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }) + ' ' + getLocalTimezoneLabel();
}

export function formatTimeForZone(time, timezone = 'UTC') {
  return timezone === 'UTC' ? formatTimeUTC(time) : formatTimeLocal(time);
}

export function formatShortDate(dateObj, timezone = 'UTC') {
  if (!(dateObj instanceof Date) || isNaN(dateObj.getTime())) return '--/-- --:--';
  const opts = { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false };
  let suffix;
  if (timezone === 'UTC') {
    opts.timeZone = 'UTC';
    suffix = ' UTC';
  } else {
    suffix = ' ' + getLocalTimezoneLabel();
  }
  return dateObj.toLocaleString('en-US', opts).replace(',', '') + suffix;
}

export function formatBuildTimestamp(isoStr, timezone = 'UTC') {
  if (!isoStr) return 'Unknown';
  const date = new Date(isoStr);
  if (isNaN(date.getTime())) return isoStr;

  const isUTC = timezone === 'UTC';
  const label = isUTC ? 'UTC' : getLocalTimezoneLabel();
  const options = {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: isUTC ? 'UTC' : undefined,
  };

  try {
    const parts = new Intl.DateTimeFormat('en-US', options).formatToParts(date);
    const getPart = (type) => parts.find((p) => p.type === type)?.value;
    return `${getPart('month')} ${getPart('day')}, ${getPart('year')} ${getPart('hour')}:${getPart('minute')} ${label}`;
  } catch {
    return isoStr;
  }
}
