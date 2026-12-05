import { API_ENDPOINTS, CME_CONFIG } from '../config/swm-config.js';
import { fetchWithTimeout } from '../utils/network.js';

function _estimateKp(speed) {
  if (!speed) return 0;
  if (speed > 800) return 7;
  if (speed > 700) return 5;
  if (speed > 500) return 3;
  return 1;
}

export function parseNestedStream(rawList) {
  if (!Array.isArray(rawList)) return [];
  const futureFallbackMs = Date.now() + 30 * 24 * 3600000;

  return rawList.map((cme) => {
    const record = {
      activityID: cme.activityID,
      startTime: cme.startTime,
      note: cme.note || '',
      status: 'DETECTED',
      refinementLevel: 1,
      impactType: 'MISS',
      speed: null,
      geometry: null,
      arrivalTime: null,
      completionTime: null,
      forecast: { kpMin: 0, kpMax: 0, isMiss: true },
      sources: { rawId: cme.activityID },
      link: cme.link,
      sourceLocation: cme.sourceLocation || 'Unknown',
    };

    const startMs = record.startTime ? new Date(record.startTime).getTime() : NaN;

    if (cme.cmeAnalyses && cme.cmeAnalyses.length > 0) {
      const analysis =
        cme.cmeAnalyses.find((a) => a.isMostAccurate) || cme.cmeAnalyses[cme.cmeAnalyses.length - 1];

      record.status = 'ANALYZED';
      record.refinementLevel = 2;
      record.speed = analysis.speed;
      record.geometry = {
        latitude: analysis.latitude,
        longitude: analysis.longitude,
        halfAngle: analysis.halfAngle,
      };

      const travelSeconds = record.speed > 0 ? CME_CONFIG.CONSTANTS.AU_KM / record.speed : 0;
      const ballisticArrival =
        travelSeconds > 0 && !isNaN(startMs) ? new Date(startMs + travelSeconds * 1000) : null;

      const isGeoHit =
        Math.abs(analysis.latitude) < analysis.halfAngle &&
        Math.abs(analysis.longitude) < analysis.halfAngle;

      let earthImpact = null;
      let earthSim = null;

      if (analysis.enlilList && analysis.enlilList.length > 0) {
        for (const sim of analysis.enlilList) {
          if (sim.impactList) {
            const impact = sim.impactList.find((i) => i.location === 'Earth');
            if (impact) {
              earthSim = sim;
              earthImpact = impact;
              break;
            }
          }
          if (!earthSim) earthSim = sim;
        }
      }

      if (earthImpact) {
        record.status = 'MODELED';
        record.refinementLevel = 3;
        record.impactType = earthImpact.isGlancingBlow ? 'GLANCING' : 'DIRECT';
        record.arrivalTime = new Date(earthImpact.arrivalTime);
        record.forecast = {
          kpMin: earthSim.kp_18 || 0,
          kpMax: earthSim.kp_90 || earthSim.kp_18 || 0,
          isMiss: false,
        };
      } else if (isGeoHit) {
        record.arrivalTime = ballisticArrival;
        const estKp = _estimateKp(record.speed);
        if (earthSim) {
          record.status = 'MODELED (OVERRIDE)';
          record.impactType = 'GEOMETRIC HIT (MODEL MISS)';
          record.forecast = { kpMin: earthSim.kp_18 || 0, kpMax: earthSim.kp_90 || estKp, isMiss: false };
        } else {
          record.status = 'ANALYZED';
          record.impactType = 'POTENTIAL HIT (ANALYSIS)';
          record.forecast = { kpMin: 0, kpMax: estKp, isMiss: false };
        }
      } else {
        record.impactType = 'MISS';
        record.arrivalTime = ballisticArrival;
        if (earthSim) {
          record.status = 'MODELED';
          record.forecast = { kpMax: earthSim.kp_18 || 0, kpMin: 0, isMiss: true };
        }
      }

      if (record.arrivalTime) {
        const duration = record.impactType === 'MISS' ? 4 : 18;
        record.completionTime = new Date(record.arrivalTime.getTime() + duration * 3600000);
      } else if (!isNaN(startMs)) {
        record.completionTime = new Date(startMs + 96 * 3600000);
      } else {
        record.completionTime = new Date(futureFallbackMs);
      }
    } else if (!isNaN(startMs)) {
      record.completionTime = new Date(startMs + 96 * 3600000);
    } else {
      record.completionTime = new Date(futureFallbackMs);
    }

    return record;
  });
}

function _isEarthDirected(record) {
  const type = String(record?.impactType || '').toUpperCase();
  return type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT');
}

function _getEventTimes(record) {
  const isHit = _isEarthDirected(record);
  const startMs = record?.startTime ? new Date(record.startTime).getTime() : NaN;
  const arrivalMs = record?.arrivalTime ? new Date(record.arrivalTime).getTime() : NaN;
  const rawCompMs = record?.completionTime ? new Date(record.completionTime).getTime() : NaN;
  const completionMs = Number.isFinite(rawCompMs)
    ? rawCompMs
    : Number.isFinite(arrivalMs)
      ? arrivalMs + (isHit ? 18 : 4) * 3600000
      : Number.isFinite(startMs)
        ? startMs + 96 * 3600000
        : NaN;
  return { startMs, arrivalMs, completionMs, isHit };
}

function _getHitSeverity(record) {
  const type = String(record?.impactType || '').toUpperCase();
  if (type.includes('DIRECT') || type.includes('HIT')) return 2;
  if (type.includes('GLANCING')) return 1;
  return 0;
}

export function selectStrategicHudCme(cmeList, now = new Date()) {
  if (!Array.isArray(cmeList) || cmeList.length === 0) {
    return { active: null, lastPast: null };
  }
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = !isNaN(nowDate.getTime()) ? nowDate.getTime() : Date.now();

  const earthDirected = [];
  for (const record of cmeList) {
    if (!record) continue;
    const { arrivalMs, completionMs, isHit } = _getEventTimes(record);
    if (!isHit || !Number.isFinite(arrivalMs)) continue;
    earthDirected.push({ record, arrivalMs, completionMs, severity: _getHitSeverity(record) });
  }

  const active = earthDirected
    .filter((item) => nowMs <= item.completionMs)
    .sort((a, b) => {
      const aImpacting = nowMs >= a.arrivalMs ? 1 : 0;
      const bImpacting = nowMs >= b.arrivalMs ? 1 : 0;
      if (bImpacting !== aImpacting) return bImpacting - aImpacting;
      if (b.severity !== a.severity) return b.severity - a.severity;
      return a.arrivalMs - b.arrivalMs;
    });

  const past = earthDirected
    .filter((item) => nowMs > item.completionMs)
    .sort((a, b) => b.arrivalMs - a.arrivalMs);

  return {
    active: active[0]?.record || null,
    lastPast: past[0]?.record || null,
  };
}

export function buildLiveCmeList(cmeList, now = new Date(), recentWindowDays = 7) {
  if (!Array.isArray(cmeList) || cmeList.length === 0) {
    return { items: [], activeThreatCount: 0, inTransitMissCount: 0, listMode: 'recent', priorityId: null };
  }
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = !isNaN(nowDate.getTime()) ? nowDate.getTime() : Date.now();
  const recentCutoffMs = recentWindowDays * 86400000;

  const activeHits = [];
  const inTransitMisses = [];
  const recentHits = [];
  const allPastHits = [];

  for (const record of cmeList) {
    if (!record || !record.activityID) continue;
    const { startMs, arrivalMs, completionMs, isHit } = _getEventTimes(record);
    const refMs = Number.isFinite(arrivalMs) ? arrivalMs : startMs;

    if (isHit && Number.isFinite(completionMs) && nowMs <= completionMs) {
      activeHits.push({ record, startMs, arrivalMs, completionMs, severity: _getHitSeverity(record) });
    } else if (
      !isHit &&
      Number.isFinite(completionMs) &&
      nowMs <= completionMs &&
      (!Number.isFinite(startMs) || nowMs >= startMs - 6 * 3600000)
    ) {
      inTransitMisses.push({ record, startMs, arrivalMs, completionMs });
    } else if (isHit && Number.isFinite(completionMs) && nowMs > completionMs) {
      allPastHits.push({ record, startMs, arrivalMs, refMs });
      if (Number.isFinite(refMs) && nowMs - refMs <= recentCutoffMs) {
        recentHits.push({ record, startMs, arrivalMs, refMs });
      }
    }
  }

  // Earth-directed closest impact first: currently impacting (nearest to arrival) -> soonest future arrival -> severity
  activeHits.sort((a, b) => {
    const aImpacting = Number.isFinite(a.arrivalMs) && nowMs >= a.arrivalMs ? 1 : 0;
    const bImpacting = Number.isFinite(b.arrivalMs) && nowMs >= b.arrivalMs ? 1 : 0;
    if (bImpacting !== aImpacting) return bImpacting - aImpacting;
    if (aImpacting && bImpacting) {
      const distDiff = Math.abs(nowMs - a.arrivalMs) - Math.abs(nowMs - b.arrivalMs);
      if (distDiff !== 0) return distDiff;
    }
    const aHasArr = Number.isFinite(a.arrivalMs);
    const bHasArr = Number.isFinite(b.arrivalMs);
    if (aHasArr && bHasArr) {
      const arrDiff = a.arrivalMs - b.arrivalMs;
      if (arrDiff !== 0) return arrDiff;
    } else if (aHasArr !== bHasArr) {
      return aHasArr ? -1 : 1;
    }
    if (b.severity !== a.severity) return b.severity - a.severity;
    return (b.startMs || 0) - (a.startMs || 0);
  });

  inTransitMisses.sort((a, b) => {
    const aHasArr = Number.isFinite(a.arrivalMs);
    const bHasArr = Number.isFinite(b.arrivalMs);
    if (aHasArr && bHasArr) return a.arrivalMs - b.arrivalMs;
    if (aHasArr !== bHasArr) return aHasArr ? -1 : 1;
    return (b.startMs || 0) - (a.startMs || 0);
  });

  const sortDesc = (a, b) => (Number.isFinite(b.refMs) ? b.refMs : 0) - (Number.isFinite(a.refMs) ? a.refMs : 0);
  recentHits.sort(sortDesc);
  allPastHits.sort(sortDesc);

  let items = [];
  let listMode = 'recent';
  if (activeHits.length > 0 || inTransitMisses.length > 0) {
    items = [...activeHits, ...inTransitMisses].map((x) => x.record);
    listMode = activeHits.length > 0 ? 'active' : 'transit';
  } else if (recentHits.length > 0) {
    items = recentHits.map((x) => x.record);
    listMode = 'recent';
  } else if (allPastHits.length > 0) {
    items = [allPastHits[0].record];
    listMode = 'recent';
  }

  return {
    items,
    activeThreatCount: activeHits.length,
    inTransitMissCount: inTransitMisses.length,
    listMode,
    priorityId: items[0]?.activityID || null,
  };
}

export const CMEModel = (() => {
  const state = {
    currentRecord: null,
    activeThreats: [],
    unifiedMasterList: [],
    targetDate: null,
    isStale: false,
    isTestMode: false,
    isRateLimited: false,
    dataAgeHours: 0,
    activeThreatCount: 0,
    inTransitMissCount: 0,
    listMode: 'recent',
    priorityId: null,
    lastFetchOk: false,
  };

  let scenarioStartTime = null;

  async function _fetchJson(baseUrl, daysBack, apiKey) {
    const today = new Date();
    const past = new Date();
    const fetchDays = daysBack || 30;
    past.setDate(today.getDate() - fetchDays);
    const fmt = (d) => d.toISOString().split('T')[0];
    const key = apiKey || 'DEMO_KEY';
    const url = `${baseUrl}?startDate=${fmt(past)}&endDate=${fmt(today)}&api_key=${encodeURIComponent(key)}`;
    const res = await fetchWithTimeout(url);
    if (res.status === 429) {
      state.isRateLimited = true;
      throw new Error('RATE_LIMIT_EXCEEDED');
    }
    if (!res.ok) throw new Error(`API Error ${res.status}`);
    return await res.json();
  }

  function _checkDataFreshness(list) {
    if (!list || list.length === 0) {
      state.dataAgeHours = 999;
      state.isStale = true;
      return;
    }
    const latestStr = list.reduce((max, cur) => (cur.startTime > max ? cur.startTime : max), '2000-01-01');
    state.dataAgeHours = (Date.now() - new Date(latestStr).getTime()) / 3600000;
    state.isStale = state.dataAgeHours > 48;
  }

  function selectEvent(id, forceTest = false) {
    const evt = state.unifiedMasterList.find((e) => e.activityID === id);
    if (evt) {
      state.currentRecord = evt;
      scenarioStartTime = evt.startTime;
      if (forceTest) state.isTestMode = true;
    }
  }

  function _pickTestPriorityEvent(source, tNow) {
    if (!source || source.length === 0) return null;
    const futureHits = source.filter(
      (e) => _isEarthDirected(e) && e.arrivalTime && !isNaN(new Date(e.arrivalTime).getTime()) && new Date(e.arrivalTime).getTime() > tNow
    );
    if (futureHits.length > 0) {
      return [...futureHits].sort((a, b) => {
        const arrDiff = new Date(a.arrivalTime).getTime() - new Date(b.arrivalTime).getTime();
        if (arrDiff !== 0) return arrDiff;
        return _getHitSeverity(b) - _getHitSeverity(a);
      })[0];
    }
    const withArrival = source.filter((e) => e.arrivalTime && !isNaN(new Date(e.arrivalTime).getTime()));
    if (withArrival.length > 0) {
      return [...withArrival].sort(
        (a, b) =>
          Math.abs(new Date(a.arrivalTime).getTime() - tNow) -
          Math.abs(new Date(b.arrivalTime).getTime() - tNow)
      )[0];
    }
    return source[source.length - 1];
  }

  function autoSelectPriorityEvent(simTime) {
    const source = state.activeThreats.length > 0 ? state.activeThreats : state.unifiedMasterList;
    if (!source || source.length === 0) {
      state.priorityId = null;
      return;
    }

    const simDate = simTime instanceof Date ? simTime : new Date(simTime || Date.now());
    const tNow = !isNaN(simDate.getTime()) ? simDate.getTime() : Date.now();

    const selected = state.isTestMode ? _pickTestPriorityEvent(source, tNow) : source[0];
    if (selected) {
      state.priorityId = selected.activityID;
      selectEvent(selected.activityID, false);
    }
  }

  function refreshSimulation(simulatedNow, isSimModeExplicit = null) {
    if (isSimModeExplicit !== null) state.isTestMode = isSimModeExplicit;
    const sourceList = state.unifiedMasterList;
    const refDate = simulatedNow instanceof Date ? simulatedNow : new Date(simulatedNow || Date.now());
    const refNow = !isNaN(refDate.getTime()) ? refDate : new Date();

    if (!sourceList || sourceList.length === 0) {
      state.activeThreats = [];
      state.currentRecord = null;
      state.targetDate = null;
      state.activeThreatCount = 0;
      state.inTransitMissCount = 0;
      state.listMode = state.isTestMode ? 'archive' : 'recent';
      state.priorityId = null;
      return;
    }

    if (state.isTestMode) {
      const archiveList = sourceList
        .filter((t) => Boolean(t && t.activityID))
        .sort((a, b) => {
          if (!a.arrivalTime && !b.arrivalTime) return new Date(b.startTime) - new Date(a.startTime);
          if (!a.arrivalTime) return 1;
          if (!b.arrivalTime) return -1;
          return new Date(a.arrivalTime).getTime() - new Date(b.arrivalTime).getTime();
        });
      const liveCounts = buildLiveCmeList(sourceList, refNow);
      state.activeThreats = archiveList;
      state.activeThreatCount = liveCounts.activeThreatCount;
      state.inTransitMissCount = liveCounts.inTransitMissCount;
      state.listMode = 'archive';
      state.priorityId = _pickTestPriorityEvent(archiveList, refNow.getTime())?.activityID || null;
    } else {
      const live = buildLiveCmeList(sourceList, refNow);
      state.activeThreats = live.items;
      state.activeThreatCount = live.activeThreatCount;
      state.inTransitMissCount = live.inTransitMissCount;
      state.listMode = live.listMode;
      state.priorityId = live.priorityId;
    }

    let isSelectionValid = false;
    if (state.currentRecord) {
      isSelectionValid = state.activeThreats.some((t) => t.activityID === state.currentRecord.activityID);
    }
    if (!isSelectionValid) autoSelectPriorityEvent(refNow);
    state.targetDate = state.currentRecord ? state.currentRecord.arrivalTime : null;
  }

  async function updateData(apiKey) {
    if (state.isTestMode) return state;
    state.isRateLimited = false;
    try {
      const rawData = await _fetchJson(
        API_ENDPOINTS.NASA_CME_RAW,
        CME_CONFIG.CONSTANTS.LOOKBACK_DAYS_RAW || 30,
        apiKey
      );
      const unifiedThreats = parseNestedStream(rawData);
      state.unifiedMasterList = unifiedThreats;
      refreshSimulation(new Date(), state.isTestMode);
      _checkDataFreshness(unifiedThreats);
      state.lastFetchOk = true;
    } catch (e) {
      state.lastFetchOk = false;
      console.error('CME Model: Data Refresh Failed', e);
    }
    return state;
  }

  function cycleEvent(direction) {
    if (!state.activeThreats || state.activeThreats.length === 0) return state;
    let currentIdx = -1;
    if (state.currentRecord) {
      currentIdx = state.activeThreats.findIndex((t) => t.activityID === state.currentRecord.activityID);
    }
    let newIndex = currentIdx + direction;
    if (newIndex >= state.activeThreats.length) newIndex = 0;
    if (newIndex < 0) newIndex = state.activeThreats.length - 1;
    selectEvent(state.activeThreats[newIndex].activityID, state.isTestMode);
    return state;
  }

  function resetAutoSelection(simulatedNow, explicitMode = null) {
    state.currentRecord = null;
    const targetMode = explicitMode !== null ? explicitMode : state.isTestMode;
    refreshSimulation(simulatedNow || new Date(), targetMode);
    return state;
  }

  function getState() {
    let vIndex = 0;
    const vTotal = state.activeThreats.length;
    if (state.currentRecord && vTotal > 0) {
      vIndex = state.activeThreats.findIndex((t) => t.activityID === state.currentRecord.activityID);
      if (vIndex === -1) vIndex = 0;
    }
    return {
      ...state,
      visualIndex: vIndex,
      visualTotal: vTotal,
      isAtPriority: Boolean(state.currentRecord && state.priorityId && state.currentRecord.activityID === state.priorityId),
      scenarioStartTime,
    };
  }

  function getStrategicHudCme(now = new Date()) {
    return selectStrategicHudCme(state.unifiedMasterList, now);
  }

  return {
    updateData,
    cycleEvent,
    refreshSimulation,
    resetAutoSelection,
    selectEvent,
    autoSelectPriorityEvent,
    getStrategicHudCme,
    getState,
  };
})();
