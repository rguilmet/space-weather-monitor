/**
 * ==========================================================================================
 * MODULE: SWM DIAGNOSTICS (FLIGHT RECORDER)
 * @file swm-diagnostics.js
 * @version v1.1.0
 * @role Data Export Utility. Generates CSV files for Telemetry Analysis and Validation.
 * @dependencies None (Pure Utility)
 * @constraints
 * - ZERO COMPRESSION: Output full code only.
 * - PURE LOGIC: Handles formatting and file generation only.
 * - MODIFIED: Added Standardized Build Timestamp & Logging [v1.1.0].
 * ==========================================================================================
 */

const SWM_DIAGNOSTICS_VERSION = "v1.1.0";
const SWM_DIAGNOSTICS_BUILD_DT = "2025-12-15T09:30:00-05:00";

console.log("[INIT] swm-diagnostics.js " + SWM_DIAGNOSTICS_VERSION + " (" + SWM_DIAGNOSTICS_BUILD_DT + ")");

const SWMDiagnostics = (function() {

    // --- INTERNAL HELPERS ---

    function _formatSafe(val) {
        if (val === null || val === undefined) return "";
        // Sanitize string to prevent CSV injection or breaking
        if (typeof val === 'string') {
            return `"${val.replace(/"/g, '""')}"`;
        }
        return val;
    }

    function _formatDateISO(dateInput) {
        if (!dateInput) return "N/A";
        const d = new Date(dateInput);
        if (isNaN(d.getTime())) return "Invalid Date";
        return d.toISOString();
    }

    // --- CORE CSV ENGINE ---

    /**
     * Converts an array of objects into a CSV string.
     * @param {Array<Object>} dataArray - The raw data to export.
     * @param {Array<string>} headers - Ordered list of CSV header names.
     * @param {Function} rowMapper - Function (item) => array of values matching headers.
     */
    function _generateCSV(dataArray, headers, rowMapper) {
        if (!dataArray || dataArray.length === 0) return "";

        // Header Row
        let csvContent = headers.join(",") + "\n";

        // Data Rows
        dataArray.forEach(item => {
            const rowValues = rowMapper(item);
            const rowString = rowValues.map(v => _formatSafe(v)).join(",");
            csvContent += rowString + "\n";
        });

        return csvContent;
    }

    /**
     * Triggers a browser download of the CSV content.
     */
    function _downloadFile(csvContent, fileName) {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        
        // Create download link
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", fileName);
        link.style.visibility = 'hidden';
        
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    // --- EXPORT HANDLERS ---

    /**
     * Exports Solar Wind Data (Context Aware).
     * @param {Object} payload - { data: Array, mode: 'LIVE'|'SIM' }
     */
    function exportSolarWind(payload) {
        const { data, mode } = payload;
        const nowStr = new Date().toISOString().replace(/[:.]/g, "-");
        // [MODIFIED v1.0.1] ISO-First Filename
        const filename = `${nowStr}_SWMD_${mode}_SolarWind.csv`;

        const headers = [
            "Timestamp_UTC",
            "Speed_km_s",
            "Density_p_cc",
            "Bz_nT",
            "Bt_nT",
            "Temp_K",
            "Source_Context"
        ];

        const csv = _generateCSV(data, headers, (row) => {
            // Live Data (NOAA Array) vs Sim Data (Scenario Tape)
            // Normalization Logic:
            
            // 1. Timestamp
            let ts = "N/A";
            if (mode === 'LIVE') {
                // NOAA Structure: row[0] is time_tag string
                // But our model might pass the processed object or raw. 
                // Assumption: Model passes the object { time, speed, ... } or raw array?
                // ADAPTATION: The Model update logic suggests we store raw objects.
                // Structure from Model: { time_tag, speed, density... } or Array?
                // Let's assume the Model will pass standardized objects.
                ts = row.time_tag || row.time; 
            } else {
                // Sim Structure: { timestamp (ms), data: { speed... } }
                ts = _formatDateISO(row.timestamp);
            }

            // 2. Values (Handle Nesting for Sim)
            const src = (mode === 'SIM') ? row.data : row;
            
            // Map fields (Handle messy NOAA casing if necessary, but Model should standardize)
            const speed = src.speed || src.speed_km_s || 0;
            const density = src.density || src.density_p_cc || 0;
            const bz = src.bz || src.bz_nt || 0;
            const bt = src.bt || src.bt_nt || 0;
            const temp = src.temp || src.temperature || 0;

            return [
                ts,
                speed,
                density,
                bz,
                bt,
                temp,
                mode
            ];
        });

        _downloadFile(csv, filename);
        console.log(`[Diagnostics] Exported ${filename} (${data.length} rows)`);
    }

    /**
     * Exports Kp Forecast Data (Context Aware).
     * @param {Object} payload - { data: Array, mode: 'LIVE'|'SIM' }
     */
    function exportKp(payload) {
        const { data, mode } = payload;
        const nowStr = new Date().toISOString().replace(/[:.]/g, "-");
        // [MODIFIED v1.0.1] ISO-First Filename
        const filename = `${nowStr}_SWMD_${mode}_Kp.csv`;

        const headers = [
            "Timestamp_UTC",
            "Kp_Value",
            "Observed_vs_Forecast",
            "Source_Context"
        ];

        const csv = _generateCSV(data, headers, (row) => {
            // 1. Timestamp
            let ts = "N/A";
            let kp = 0;
            let type = "unknown";

            if (mode === 'LIVE') {
                // NOAA Structure (from model): { time: Date, kp: Float, observed: String }
                ts = _formatDateISO(row.time);
                kp = row.kp;
                type = row.observed;
            } else {
                // Sim Structure: { time: Date, kp: Float, observed: String }
                // (Simulated forecast structure matches Live structure in Model)
                ts = _formatDateISO(row.time);
                kp = row.kp;
                type = row.observed;
            }

            return [
                ts,
                kp,
                type,
                mode
            ];
        });

        _downloadFile(csv, filename);
        console.log(`[Diagnostics] Exported ${filename} (${data.length} rows)`);
    }

    return {
        exportSolarWind,
        exportKp
    };

})();