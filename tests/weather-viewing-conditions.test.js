import { describe, expect, it } from 'vitest';
import { computeClearingSummary, generateChaserRating, parseOpenMeteoResponse } from '../src/models/swm-model-weather.js';
import { computeNowcastTimerState, SWMViewWeather } from '../src/views/swm-view-weather.js';

describe('v8.8.0 Viewing Conditions (Local Sky) Nowcast, Layers & Tooltips', () => {
  it('fixes Cloud:1% label to Precip Chance:1%, renders icon+Viewing Conditions title, cloud layers, visibility & bar hover tooltip', () => {
    document.body.innerHTML = '<div id="local-conditions-container"></div>';
    SWMViewWeather.renderWeatherCard(
      {
        isStale: false,
        currentWeather: {
          time: new Date('2026-12-05T18:45:00Z'),
          isLiveNowcast: true,
          temperature_2m: 8.2,
          apparent_temperature: 6.1,
          relative_humidity_2m: 86,
          dew_point_2m: 6.7,
          wind_speed_10m: 7.2,
          wind_direction_10m: 315,
          wind_gusts_10m: 18.0,
          weather_code: 2, // Partly Cloudy ("Cloud" type -> must NOT print "Cloud: 1%")
          precipitation_probability: 1,
          cloud_cover: 76,
          cloud_cover_low: 70,
          cloud_cover_mid: 15,
          cloud_cover_high: 20,
          visibility: 24140,
        },
        next12hClouds: [
          { time: new Date('2026-12-05T19:00:00Z'), cloud_cover: 76, cloud_cover_low: 70, cloud_cover_mid: 15, cloud_cover_high: 20 },
          { time: new Date('2026-12-05T20:00:00Z'), cloud_cover: 12, cloud_cover_low: 5, cloud_cover_mid: 5, cloud_cover_high: 10 },
          { time: new Date('2026-12-05T21:00:00Z'), cloud_cover: 2, cloud_cover_low: 0, cloud_cover_mid: 0, cloud_cover_high: 2 },
        ],
        rating: { status: 'red', description: 'Obscured: 76% Cloud Cover.' },
      },
      { timezone: 'UTC' }
    );

    const container = document.getElementById('local-conditions-container');
    const txt = container.textContent;
    expect(txt).toContain('⛅ Viewing Conditions (Local Sky)');
    expect(txt).toContain('Precip Chance: 1%');
    expect(txt).not.toContain('Cloud: 1%');
    expect(txt).toContain('Layers: L 70% • M 15% • H 20%');
    expect(txt).toContain('Vis:');
    expect(txt).toContain('Crisp');
    expect(txt).toContain('Wind (NW)');
    expect(txt).toContain('Clears ~');

    const hit1 = container.querySelector('.weather-bar-hit[data-w-slot="1"]');
    const tip = container.querySelector('.weather-bar-tooltip');
    expect(hit1).not.toBeNull();
    expect(tip.classList.contains('hidden')).toBe(true);

    hit1.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
    expect(tip.classList.contains('hidden')).toBe(false);
    expect(tip.textContent).toContain('12% Clouds');
    expect(container.querySelector('.weather-bar[data-w-slot="1"]').classList.contains('weather-bar-active')).toBe(true);

    container.dispatchEvent(new MouseEvent('pointerleave', { bubbles: false }));
    expect(tip.classList.contains('hidden')).toBe(true);
  });

  it('parseOpenMeteoResponse prefers 15m current= nowcast, selects nearest hour, and generateChaserRating distinguishes thin high cirrus', () => {
    const raw = {
      current: {
        time: '2026-12-05T18:45',
        temperature_2m: 9.0,
        apparent_temperature: 7.5,
        relative_humidity_2m: 78,
        dew_point_2m: 5.2,
        weather_code: 2,
        cloud_cover: 22,
        cloud_cover_low: 5,
        cloud_cover_mid: 10,
        cloud_cover_high: 22,
        wind_speed_10m: 8.0,
        wind_direction_10m: 290,
        wind_gusts_10m: 16.0,
        visibility: 20000,
      },
      hourly: {
        time: ['2026-12-05T18:00', '2026-12-05T19:00', '2026-12-05T20:00'],
        temperature_2m: [8.0, 7.5, 6.0],
        relative_humidity_2m: [80, 82, 85],
        wind_speed_10m: [7.0, 6.0, 5.0],
        wind_direction_10m: [300, 305, 310],
        weather_code: [3, 2, 0],
        precipitation_probability: [5, 1, 0],
        cloud_cover: [76, 25, 4],
      },
    };

    const parsed = parseOpenMeteoResponse(raw, new Date('2026-12-05T18:55:00Z'));
    expect(parsed.currentWeather.isLiveNowcast).toBe(true);
    expect(parsed.currentWeather.cloud_cover).toBe(22);
    expect(parsed.next12hClouds[0].time.toISOString()).toBe('2026-12-05T19:00:00.000Z');
    const clearing = computeClearingSummary(parsed.currentWeather, parsed.next12hClouds);
    expect(clearing.status).toBe('CLEARING');

    const cirrus = generateChaserRating({
      cloud_cover: 75,
      cloud_cover_low: 0,
      cloud_cover_mid: 10,
      cloud_cover_high: 75,
      wind_speed_10m: 8,
    });
    expect(cirrus.status).toBe('yellow');
    expect(cirrus.description).toContain('Thin High Cirrus');
  });
});

describe('v8.8.1 15-pip nowcast egg timer', () => {
  it('computes remaining/spent pips and overdue state across 0m, 6m, and 16m elapsed', () => {
    const slot = new Date('2026-12-05T19:00:00Z');
    expect(computeNowcastTimerState(slot, new Date('2026-12-05T19:00:15Z'))).toMatchObject({
      elapsedMins: 0,
      remainingPips: 15,
      spentPips: 0,
      isOverdue: false,
    });
    expect(computeNowcastTimerState(slot, new Date('2026-12-05T19:06:15Z'))).toMatchObject({
      elapsedMins: 6,
      remainingPips: 9,
      spentPips: 6,
      isOverdue: false,
    });
    expect(computeNowcastTimerState(slot, new Date('2026-12-05T19:16:00Z'))).toMatchObject({
      elapsedMins: 16,
      remainingPips: 0,
      spentPips: 15,
      isOverdue: true,
    });
  });

  it('renders 15 pips (9 active, 6 spent), hover tooltip, and invokes onRefresh on click', () => {
    const container = document.createElement('div');
    container.id = 'local-conditions-container';
    document.body.innerHTML = '';
    document.body.appendChild(container);

    const slot = new Date('2026-12-05T19:00:00Z');
    const now = new Date('2026-12-05T19:06:10Z');
    let refreshCount = 0;

    SWMViewWeather.renderWeatherCard(
      {
        isStale: false,
        currentWeather: {
          time: slot,
          isLiveNowcast: true,
          temperature_2m: 9,
          wind_speed_10m: 7,
          dew_point_2m: 7,
          cloud_cover: 17,
          precipitation_probability: 1,
          weather_code: 0,
        },
        rating: { status: 'yellow', description: 'Partial View Risk: 17% Cloud Cover.' },
        hourlyData: [],
      },
      {
        timezone: 'UTC',
        now,
        onRefresh: () => {
          refreshCount += 1;
        },
      }
    );

    const btn = container.querySelector('.weather-egg-timer[data-action="refresh-weather"]');
    expect(btn).not.toBeNull();
    expect(container.querySelectorAll('.egg-pip')).toHaveLength(15);
    expect(container.querySelectorAll('.egg-pip-active')).toHaveLength(9);
    const spentPips = [...container.querySelectorAll('.egg-pip-spent')];
    expect(spentPips).toHaveLength(6);
    expect(spentPips.every((el) => el.className.includes('bg-amber-700/55'))).toBe(true);
    expect(btn.getAttribute('title')).toContain('Next nowcast ~19:15 UTC (9m left)');
    expect(btn.getAttribute('title')).toContain('Click to refresh');

    btn.click();
    expect(refreshCount).toBe(1);
  });
});

describe('v8.12.0 Multi-Model Sky Consensus', () => {
  const mkHourly = (cloudByModel, codeByModel = {}) => {
    const hourly = { time: ['2026-12-05T22:00', '2026-12-05T23:00', '2026-12-06T00:00'] };
    for (const [model, arr] of Object.entries(cloudByModel)) {
      hourly[`cloud_cover_${model}`] = arr;
      hourly[`cloud_cover_low_${model}`] = arr;
      hourly[`weather_code_${model}`] = codeByModel[model] || arr.map(() => 0);
      hourly[`precipitation_probability_${model}`] = arr.map(() => 0);
      hourly[`temperature_2m_${model}`] = arr.map(() => 7);
      hourly[`relative_humidity_2m_${model}`] = arr.map(() => 80);
      hourly[`wind_speed_10m_${model}`] = arr.map(() => 10);
    }
    return hourly;
  };

  it('parseOpenMeteoResponse uses the multi-model median instead of the optimistic first model and flags disagreement', () => {
    const raw = {
      // Unsuffixed current block mimics Open-Meteo returning the first model (GFS/HRRR) = 0% cloud
      current: { time: '2026-12-05T22:00', temperature_2m: 6.9, cloud_cover: 0, weather_code: 0, wind_speed_10m: 10 },
      hourly: mkHourly({
        gfs_seamless: [0, 0, 0],
        ecmwf_ifs025: [35, 38, 38],
        icon_seamless: [17, 4, 56],
        gem_seamless: [5, 0, 0],
      }),
    };
    const parsed = parseOpenMeteoResponse(raw, new Date('2026-12-05T22:01:00Z'));
    const cw = parsed.currentWeather;
    expect(cw.model_count).toBe(4);
    expect(cw.cloud_cover).toBeCloseTo(11, 0);
    expect(cw.cloud_cover_min).toBe(0);
    expect(cw.cloud_cover_max).toBe(35);
    expect(cw.models_disagree).toBe(true);
    expect(cw.model_clouds.map((m) => m.label)).toContain('ECMWF');
    expect(parsed.next12hClouds[2].cloud_cover).toBeCloseTo(19, 0);

    const rating = generateChaserRating(cw);
    expect(rating.status).not.toBe('green');
  });

  it('flags Uncertain Sky when median is clear but models disagree, and Obscured when most models report drizzle/rain', () => {
    const uncertain = generateChaserRating({
      cloud_cover: 5,
      cloud_cover_min: 0,
      cloud_cover_max: 40,
      models_disagree: true,
      wind_speed_10m: 5,
      weather_code: 0,
    });
    expect(uncertain.status).toBe('yellow');
    expect(uncertain.description).toContain('models disagree');

    const raw = {
      hourly: mkHourly(
        {
          gfs_seamless: [10, 10, 10],
          ecmwf_ifs025: [20, 20, 20],
          icon_seamless: [15, 15, 15],
          gem_seamless: [12, 12, 12],
        },
        {
          gfs_seamless: [0, 0, 0],
          ecmwf_ifs025: [51, 51, 51],
          icon_seamless: [53, 53, 53],
          gem_seamless: [3, 3, 3],
        }
      ),
    };
    const parsed = parseOpenMeteoResponse(raw, new Date('2026-12-05T22:00:00Z'));
    expect(parsed.currentWeather.weather_code).toBe(53);
    const rating = generateChaserRating(parsed.currentWeather);
    expect(rating.status).toBe('red');
    expect(rating.description).toContain('Drizzle');
  });

  it('SWMViewWeather renders a model-range badge with per-model tooltip and amber styling on disagreement', () => {
    document.body.innerHTML = '<div id="local-conditions-container"></div>';
    const currentWeather = {
      time: new Date('2026-12-05T22:00:00Z'),
      isLiveNowcast: true,
      temperature_2m: 7,
      wind_speed_10m: 10,
      dew_point_2m: 3,
      relative_humidity_2m: 78,
      weather_code: 1,
      precipitation_probability: 0,
      cloud_cover: 11,
      cloud_cover_min: 0,
      cloud_cover_max: 35,
      model_count: 4,
      models_disagree: true,
      model_clouds: [
        { model: 'gfs_seamless', label: 'GFS/HRRR', cloud_cover: 0 },
        { model: 'ecmwf_ifs025', label: 'ECMWF', cloud_cover: 35 },
      ],
    };
    SWMViewWeather.renderWeatherCard(
      { isStale: false, currentWeather, rating: generateChaserRating(currentWeather), next12hClouds: [] },
      { timezone: 'UTC', now: new Date('2026-12-05T22:01:00Z') }
    );
    const badge = [...document.querySelectorAll('#local-conditions-container span')].find((el) =>
      el.textContent.includes('Models disagree')
    );
    expect(badge).toBeDefined();
    expect(badge.textContent).toContain('0\u201335%');
    expect(badge.className).toContain('text-amber-300');
    expect(badge.getAttribute('title')).toContain('ECMWF: 35%');
  });
});
