import { sanitizeCsvCell } from '../utils/sanitize.js';

function _formatDateISO(dateInput) {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  return isNaN(d.getTime()) ? 'Invalid Date' : d.toISOString();
}

export function generateCSV(dataArray, headers, rowMapper) {
  if (!Array.isArray(dataArray) || dataArray.length === 0) return '';
  const lines = [headers.join(',')];
  for (const item of dataArray) {
    const rowValues = rowMapper(item);
    lines.push(rowValues.map((v) => sanitizeCsvCell(v)).join(','));
  }
  return lines.join('\n') + '\n';
}

function _downloadFile(csvContent, fileName) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const SWMDiagnostics = {
  exportSolarWind({ data, mode }) {
    const nowStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${nowStr}_SWMD_${mode}_SolarWind.csv`;
    const headers = ['Timestamp_UTC', 'Speed_km_s', 'Density_p_cc', 'Bz_nT', 'Bt_nT', 'Temp_K', 'Source_Context'];

    const csv = generateCSV(data, headers, (row) => {
      const ts = mode === 'LIVE' ? row.time_tag || row.time : _formatDateISO(row.timestamp);
      const src = mode === 'SIM' ? row.data : row;
      return [
        ts,
        src.speed ?? src.speed_km_s ?? 0,
        src.density ?? src.density_p_cc ?? 0,
        src.bz ?? src.bz_nt ?? 0,
        src.bt ?? src.bt_nt ?? 0,
        src.temp ?? src.temperature ?? 0,
        mode,
      ];
    });

    _downloadFile(csv, filename);
    return csv;
  },

  exportKp({ data, mode }) {
    const nowStr = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${nowStr}_SWMD_${mode}_Kp.csv`;
    const headers = ['Timestamp_UTC', 'Kp_Value', 'Observed_vs_Forecast', 'Source_Context'];

    const csv = generateCSV(data, headers, (row) => [
      _formatDateISO(row.time),
      row.kp,
      row.observed,
      mode,
    ]);

    _downloadFile(csv, filename);
    return csv;
  },
};
