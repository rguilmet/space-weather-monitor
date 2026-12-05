import { API_ENDPOINTS, CME_CONFIG } from '../config/swm-config.js';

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

export function selectStrategicHudCme(cmeList, now = new Date()) {
  if (!Array.isArray(cmeList) || cmeList.length === 0) {
    return { active: null, lastPast: null };
  }
  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = !isNaN(nowDate.getTime()) ? nowDate.getTime() : Date.now();

  const earthDirected = [];
  for (const record of cmeList) {
    if (!record || !record.arrivalTime) continue;
    const type = String(record.impactType || '').toUpperCase();
    if (!type.includes('DIRECT') && !type.includes('GLANCING') && !type.includes('HIT')) continue;
    const arrivalMs = new Date(record.arrivalTime).getTime();
    if (!Number.isFinite(arrivalMs)) continue;
    const rawCompMs = record.completionTime ? new Date(record.completionTime).getTime() : NaN;
    const completionMs = Number.isFinite(rawCompMs) ? rawCompMs : arrivalMs + 18 * 3600000;
    const severity = type.includes('DIRECT') || type.includes('HIT') ? 2 : 1;
    earthDirected.push({ record, arrivalMs, completionMs, severity });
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
    const res = await fetch(url);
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

  function autoSelectPriorityEvent(simTime) {
    const source = state.activeThreats.length > 0 ? state.activeThreats : state.unifiedMasterList;
    if (!source || source.length === 0) return;

    const tNow = simTime.getTime();
    const futureEvents = source.filter((e) => e.arrivalTime && new Date(e.arrivalTime).getTime() > tNow);

    let selected = null;
    if (futureEvents.length > 0) {
      futureEvents.sort((a, b) => {
        const getScore = (e) => {
          const type = (e.impactType || '').toUpperCase();
          if (type.includes('DIRECT') || type.includes('HIT')) return 2;
          if (type.includes('GLANCING')) return 1;
          return 0;
        };
        const diff = getScore(b) - getScore(a);
        if (diff !== 0) return diff;
        return new Date(a.arrivalTime).getTime() - new Date(b.arrivalTime).getTime();
      });
      selected = futureEvents[0];
    } else {
      const sorted = [...source].sort((a, b) => {
        const tA = a.arrivalTime ? new Date(a.arrivalTime).getTime() : 0;
        const tB = b.arrivalTime ? new Date(b.arrivalTime).getTime() : 0;
        return tA - tB;
      });
      selected = sorted[sorted.length - 1];
    }

    if (selected) selectEvent(selected.activityID, false);
  }

  function refreshSimulation(simulatedNow, isSimModeExplicit = null) {
    if (isSimModeExplicit !== null) state.isTestMode = isSimModeExplicit;
    const sourceList = state.unifiedMasterList;

    if (!sourceList || sourceList.length === 0) {
      state.activeThreats = [];
      state.currentRecord = null;
      state.targetDate = null;
      return;
    }

    const activeList = sourceList
      .filter((t) => {
        if (!t.activityID) return false;
        if (state.isTestMode) return true;
        const type = t.impactType || 'MISS';
        return type.includes('DIRECT') || type.includes('GLANCING') || type.includes('HIT');
      })
      .sort((a, b) => {
        if (!a.arrivalTime && !b.arrivalTime) return new Date(b.startTime) - new Date(a.startTime);
        if (!a.arrivalTime) return 1;
        if (!b.arrivalTime) return -1;
        return a.arrivalTime - b.arrivalTime;
      });

    state.activeThreats = activeList;

    let isSelectionValid = false;
    if (state.currentRecord) {
      isSelectionValid = state.activeThreats.some((t) => t.activityID === state.currentRecord.activityID);
    }
    if (!isSelectionValid) autoSelectPriorityEvent(simulatedNow);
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
    } catch (e) {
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
