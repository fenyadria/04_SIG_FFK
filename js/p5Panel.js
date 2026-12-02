import { P5_INDICATORS } from "./config.js";
import { escapeHtml } from "./popups.js";

// ============================================================================
// Panel P5: Peta Dinamis Runtun Waktu, Time-Slider, Grafik Tren, & CRUD Periode
// ============================================================================

function hitungCentroidBBox(feature) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    function walk(coords) {
        if (!Array.isArray(coords)) return;
        if (coords.length >= 2 && typeof coords[0] === "number") {
            minX = Math.min(minX, coords[0]);
            maxX = Math.max(maxX, coords[0]);
            minY = Math.min(minY, coords[1]);
            maxY = Math.max(maxY, coords[1]);
        } else {
            coords.forEach(walk);
        }
    }

    walk(feature.geometry?.coordinates);
    return {
        lat: Number(((minY + maxY) / 2).toFixed(4)),
        lon: Number(((minX + maxX) / 2).toFixed(4))
    };
}

function nextMonthString(yyyyMm) {
    if (!yyyyMm || !/^\d{4}-\d{2}$/.test(yyyyMm)) return "2026-11";
    const [y, m] = yyyyMm.split("-").map(Number);
    const nextM = m === 12 ? 1 : m + 1;
    const nextY = m === 12 ? y + 1 : y;
    return `${nextY}-${String(nextM).padStart(2, "0")}`;
}

function parseCsvLines(text) {
    const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    if (lines.length < 2) return [];

    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const rows = [];
    for (let i = 1; i < lines.length; i += 1) {
        const cols = lines[i].split(",").map((c) => c.trim());
        const obj = {};
        headers.forEach((h, idx) => {
            obj[h] = cols[idx] ?? "";
        });
        rows.push(obj);
    }
    return rows;
}

export function initP5Panel({
    container,
    kecamatanFeatures,
    db,
    onStateChange,
    notify
}) {
    const sortedKec = [...kecamatanFeatures]
        .map((f) => ({
            kdcpum: f.properties.kdcpum,
            nama: f.properties.nama_kecamatan,
            centroid: hitungCentroidBBox(f)
        }))
        .sort((a, b) => a.kdcpum.localeCompare(b.kdcpum));

    let allRows = [];
    let periods = [];
    let activePeriod = "";
    let activeIndicator = "suhu_rata2_c";
    let selectedChartTarget = "ALL";
    let playTimer = null;
    let trendChart = null;
    let activeSubTab = "tambah";

    container.innerHTML = `
        <div class="panel-section">
            <div class="panel-header-row">
                <h3>P5 - Iklim Dinamis (Runtun Waktu)</h3>
                <span id="p5-period-count" class="pill-info">0 periode</span>
            </div>

            <div class="form-row">
                <label class="field-label" for="p5-indicator-select">Indikator Peta &amp; Grafik</label>
                <select id="p5-indicator-select" class="input-control">
                    <option value="suhu_rata2_c">Suhu Udara Rata-rata (&deg;C)</option>
                    <option value="curah_hujan_mm">Curah Hujan Bulanan (mm)</option>
                </select>
            </div>

            <div class="slider-card">
                <div class="slider-top">
                    <div>
                        <span class="slider-label">Periode Aktif:</span>
                        <strong id="p5-active-period">-</strong>
                        <span id="p5-sim-badge" class="badge-sim" style="display:none;">SIMULASI</span>
                    </div>
                    <div class="slider-buttons">
                        <button type="button" id="p5-prev-btn" class="btn-icon" title="Periode Sebelumnya">&lsaquo;</button>
                        <button type="button" id="p5-play-btn" class="btn-icon" title="Putar / Jeda Animasi">&#9654;</button>
                        <button type="button" id="p5-next-btn" class="btn-icon" title="Periode Berikutnya">&rsaquo;</button>
                    </div>
                </div>
                <input id="p5-time-slider" type="range" min="0" max="0" value="0" step="1" class="range-slider" />
                <div id="p5-slider-ticks" class="slider-ticks"></div>
            </div>
        </div>

        <div class="panel-section">
            <div class="panel-header-row">
                <h4>Grafik Tren Antarperiode</h4>
                <select id="p5-chart-kec-select" class="input-control input-compact">
                    <option value="ALL">Rata-rata 20 Kecamatan</option>
                    ${sortedKec.map((k) => `<option value="${escapeHtml(k.kdcpum)}">${escapeHtml(k.nama)}</option>`).join("")}
                </select>
            </div>
            <div class="chart-wrap">
                <canvas id="p5-trend-chart"></canvas>
            </div>
        </div>

        <div class="panel-section">
            <div class="subtab-bar">
                <button type="button" class="subtab-btn active" data-p5-subtab="tambah">Tambah / Update Periode</button>
                <button type="button" class="subtab-btn" data-p5-subtab="kelola">Edit / Hapus Data</button>
            </div>

            <div id="p5-subtab-tambah">
                <p class="help-text">
                    Tambahkan atau perbarui 1 periode data baru untuk 20 kecamatan. Setelah disimpan, slider, grafik tren, dan peta P5 langsung berubah.
                </p>

                <div class="grid-2">
                    <div class="form-row">
                        <label class="field-label" for="p5-input-periode">Periode (YYYY-MM)</label>
                        <input id="p5-input-periode" type="month" class="input-control" value="2026-11" />
                    </div>
                    <div class="form-row">
                        <label class="field-label" for="p5-input-sumber">Sumber Data</label>
                        <input id="p5-input-sumber" type="text" class="input-control" value="Input WebGIS (Demo)" />
                    </div>
                </div>

                <label class="checkbox-row">
                    <input id="p5-input-simulasi" type="checkbox" />
                    <span>Tandai periode ini sebagai data <strong>SIMULASI</strong></span>
                </label>

                <div class="btn-row-wrap">
                    <label class="btn-secondary btn-sm file-btn">
                        Import CSV
                        <input id="p5-csv-file" type="file" accept=".csv" hidden />
                    </label>
                    <button type="button" id="p5-fetch-era5-btn" class="btn-secondary btn-sm">Tarik ERA5-Land</button>
                    <button type="button" id="p5-fill-sim-btn" class="btn-secondary btn-sm">Isi Simulasi Cepat</button>
                </div>

                <div class="table-scroll-sm">
                    <table class="mini-table">
                        <thead>
                            <tr>
                                <th>Kecamatan</th>
                                <th>Suhu (&deg;C)</th>
                                <th>Hujan (mm)</th>
                            </tr>
                        </thead>
                        <tbody id="p5-batch-tbody"></tbody>
                    </table>
                </div>

                <button type="button" id="p5-save-batch-btn" class="btn-primary btn-block">
                    Simpan Periode ke Database
                </button>
            </div>

            <div id="p5-subtab-kelola" style="display:none;">
                <div class="grid-2">
                    <div class="form-row">
                        <label class="field-label" for="p5-edit-periode">Pilih Periode</label>
                        <select id="p5-edit-periode" class="input-control"></select>
                    </div>
                    <div class="form-row">
                        <label class="field-label" for="p5-edit-kec">Pilih Kecamatan</label>
                        <select id="p5-edit-kec" class="input-control">
                            ${sortedKec.map((k) => `<option value="${escapeHtml(k.kdcpum)}">${escapeHtml(k.nama)}</option>`).join("")}
                        </select>
                    </div>
                </div>

                <div class="grid-2">
                    <div class="form-row">
                        <label class="field-label" for="p5-edit-suhu">Suhu (&deg;C)</label>
                        <input id="p5-edit-suhu" type="number" step="0.01" class="input-control" />
                    </div>
                    <div class="form-row">
                        <label class="field-label" for="p5-edit-hujan">Curah Hujan (mm)</label>
                        <input id="p5-edit-hujan" type="number" step="0.1" class="input-control" />
                    </div>
                </div>

                <div class="form-row">
                    <label class="field-label" for="p5-edit-sumber">Sumber</label>
                    <input id="p5-edit-sumber" type="text" class="input-control" />
                </div>

                <label class="checkbox-row">
                    <input id="p5-edit-simulasi" type="checkbox" />
                    <span>Berlabel <strong>SIMULASI</strong></span>
                </label>

                <div class="btn-row">
                    <button type="button" id="p5-update-row-btn" class="btn-primary btn-sm">Simpan Ubah</button>
                    <button type="button" id="p5-delete-row-btn" class="btn-danger btn-sm">Hapus Baris</button>
                </div>
                <button type="button" id="p5-delete-period-btn" class="btn-danger-outline btn-block" style="margin-top:8px;">
                    Hapus Seluruh Periode Terpilih
                </button>
            </div>
        </div>
    `;

    const elIndicator = container.querySelector("#p5-indicator-select");
    const elPeriodCount = container.querySelector("#p5-period-count");
    const elActivePeriod = container.querySelector("#p5-active-period");
    const elSimBadge = container.querySelector("#p5-sim-badge");
    const elSlider = container.querySelector("#p5-time-slider");
    const elSliderTicks = container.querySelector("#p5-slider-ticks");
    const elPrevBtn = container.querySelector("#p5-prev-btn");
    const elPlayBtn = container.querySelector("#p5-play-btn");
    const elNextBtn = container.querySelector("#p5-next-btn");
    const elChartKec = container.querySelector("#p5-chart-kec-select");
    const elChartCanvas = container.querySelector("#p5-trend-chart");

    const elBatchTbody = container.querySelector("#p5-batch-tbody");
    const elInputPeriode = container.querySelector("#p5-input-periode");
    const elInputSumber = container.querySelector("#p5-input-sumber");
    const elInputSim = container.querySelector("#p5-input-simulasi");
    const elCsvFile = container.querySelector("#p5-csv-file");
    const elFetchEra5Btn = container.querySelector("#p5-fetch-era5-btn");
    const elFillSimBtn = container.querySelector("#p5-fill-sim-btn");
    const elSaveBatchBtn = container.querySelector("#p5-save-batch-btn");

    const elEditPeriode = container.querySelector("#p5-edit-periode");
    const elEditKec = container.querySelector("#p5-edit-kec");
    const elEditSuhu = container.querySelector("#p5-edit-suhu");
    const elEditHujan = container.querySelector("#p5-edit-hujan");
    const elEditSumber = container.querySelector("#p5-edit-sumber");
    const elEditSim = container.querySelector("#p5-edit-simulasi");
    const elUpdateRowBtn = container.querySelector("#p5-update-row-btn");
    const elDeleteRowBtn = container.querySelector("#p5-delete-row-btn");
    const elDeletePeriodBtn = container.querySelector("#p5-delete-period-btn");

    function getRowsForPeriod(periode) {
        return allRows.filter((r) => r.periode === periode);
    }

    function renderBatchInputs(prefillMap = null) {
        const latestPeriod = periods[periods.length - 1];
        const fallbackMap = new Map(getRowsForPeriod(latestPeriod).map((r) => [r.kdcpum, r]));

        elBatchTbody.innerHTML = sortedKec
            .map((k) => {
                const src = prefillMap?.get(k.kdcpum) || fallbackMap.get(k.kdcpum);
                const suhuVal = src ? Number(src.suhu_rata2_c).toFixed(2) : "27.50";
                const hujanVal = src ? Number(src.curah_hujan_mm).toFixed(1) : "180.0";
                return `
                    <tr data-kd="${escapeHtml(k.kdcpum)}">
                        <td>${escapeHtml(k.nama)}</td>
                        <td><input type="number" step="0.01" class="mini-input p5-b-suhu" value="${suhuVal}" /></td>
                        <td><input type="number" step="0.1" class="mini-input p5-b-hujan" value="${hujanVal}" /></td>
                    </tr>
                `;
            })
            .join("");
    }

    function syncEditFormFields() {
        const p = elEditPeriode.value;
        const kd = elEditKec.value;
        const found = allRows.find((r) => r.periode === p && r.kdcpum === kd);
        if (found) {
            elEditSuhu.value = found.suhu_rata2_c;
            elEditHujan.value = found.curah_hujan_mm;
            elEditSumber.value = found.sumber || "";
            elEditSim.checked = Boolean(found.is_simulasi);
            elDeleteRowBtn.disabled = false;
        } else {
            elEditSuhu.value = "";
            elEditHujan.value = "";
            elEditSumber.value = "Input WebGIS";
            elEditSim.checked = true;
            elDeleteRowBtn.disabled = true;
        }
    }

    function renderTrendChart() {
        if (!window.Chart) return;

        const indMeta = P5_INDICATORS[activeIndicator] || P5_INDICATORS.suhu_rata2_c;
        const values = periods.map((per) => {
            const pRows = getRowsForPeriod(per);
            if (selectedChartTarget === "ALL") {
                const nums = pRows
                    .map((r) => Number(r[activeIndicator]))
                    .filter((n) => Number.isFinite(n));
                if (!nums.length) return null;
                return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));
            }
            const found = pRows.find((r) => r.kdcpum === selectedChartTarget);
            return found ? Number(found[activeIndicator]) : null;
        });

        const pointRadii = periods.map((p) => (p === activePeriod ? 6 : 3));
        const pointColors = periods.map((p) =>
            p === activePeriod
                ? "#0f172a"
                : activeIndicator === "suhu_rata2_c"
                  ? "#ea580c"
                  : "#2563eb"
        );
        const lineColor = activeIndicator === "suhu_rata2_c" ? "#ea580c" : "#2563eb";
        const fillColor =
            activeIndicator === "suhu_rata2_c" ? "rgba(234, 88, 12, 0.14)" : "rgba(37, 99, 235, 0.14)";

        if (trendChart) {
            trendChart.data.labels = periods;
            trendChart.data.datasets[0].label = `${indMeta.shortLabel}`;
            trendChart.data.datasets[0].data = values;
            trendChart.data.datasets[0].borderColor = lineColor;
            trendChart.data.datasets[0].backgroundColor = fillColor;
            trendChart.data.datasets[0].pointRadius = pointRadii;
            trendChart.data.datasets[0].pointBackgroundColor = pointColors;
            trendChart.options.scales.y.title.text = indMeta.unit;
            trendChart.update();
            return;
        }

        trendChart = new window.Chart(elChartCanvas.getContext("2d"), {
            type: "line",
            data: {
                labels: periods,
                datasets: [
                    {
                        label: indMeta.shortLabel,
                        data: values,
                        borderColor: lineColor,
                        backgroundColor: fillColor,
                        borderWidth: 2,
                        fill: true,
                        tension: 0.25,
                        pointRadius: pointRadii,
                        pointBackgroundColor: pointColors
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => `${ctx.parsed.y ?? "-"} ${indMeta.unit}`
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: { font: { size: 10 }, maxRotation: 45, minRotation: 0 }
                    },
                    y: {
                        title: { display: true, text: indMeta.unit, font: { size: 10 } },
                        ticks: { font: { size: 10 } }
                    }
                }
            }
        });
    }

    function applyCurrentSelection(activateMapLayer = false) {
        const idx = periods.indexOf(activePeriod);
        elSlider.min = 0;
        elSlider.max = Math.max(0, periods.length - 1);
        elSlider.value = Math.max(0, idx);

        const rows = getRowsForPeriod(activePeriod);
        const hasSim = rows.some((r) => Boolean(r.is_simulasi));

        elActivePeriod.textContent = activePeriod || "-";
        elSimBadge.style.display = hasSim ? "inline-block" : "none";
        elPeriodCount.textContent = `${periods.length} periode`;

        if (periods.length) {
            const first = periods[0];
            const last = periods[periods.length - 1];
            elSliderTicks.innerHTML = `<span>${first}</span><span>${periods.length > 2 ? activePeriod : ""}</span><span>${last}</span>`;
        } else {
            elSliderTicks.innerHTML = "";
        }

        renderTrendChart();

        if (onStateChange) {
            onStateChange({
                periode: activePeriod,
                indicator: activeIndicator,
                rows,
                hasSimulasi: hasSim,
                activateMapLayer
            });
        }
    }

    async function reloadFromDb(preferredPeriod = null, activateMapLayer = false) {
        allRows = await db.fetchIklimBulanan();
        periods = Array.from(new Set(allRows.map((r) => r.periode))).sort();

        if (preferredPeriod && periods.includes(preferredPeriod)) {
            activePeriod = preferredPeriod;
        } else if (!periods.includes(activePeriod)) {
            activePeriod = periods[periods.length - 1] || "";
        }

        elInputPeriode.value = nextMonthString(periods[periods.length - 1] || "2026-10");
        elEditPeriode.innerHTML = periods
            .map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`)
            .join("");
        if (activePeriod) {
            elEditPeriode.value = activePeriod;
        }

        renderBatchInputs();
        syncEditFormFields();
        applyCurrentSelection(activateMapLayer);
    }

    function stopPlayback() {
        if (playTimer) {
            clearInterval(playTimer);
            playTimer = null;
            elPlayBtn.innerHTML = "&#9654;";
        }
    }

    // Event bindings
    container.querySelectorAll("[data-p5-subtab]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeSubTab = btn.dataset.p5Subtab;
            container.querySelectorAll("[data-p5-subtab]").forEach((b) =>
                b.classList.toggle("active", b.dataset.p5Subtab === activeSubTab)
            );
            container.querySelector("#p5-subtab-tambah").style.display =
                activeSubTab === "tambah" ? "block" : "none";
            container.querySelector("#p5-subtab-kelola").style.display =
                activeSubTab === "kelola" ? "block" : "none";
        });
    });

    elIndicator.addEventListener("change", () => {
        activeIndicator = elIndicator.value;
        applyCurrentSelection(true);
    });

    elSlider.addEventListener("input", () => {
        stopPlayback();
        const idx = Number(elSlider.value);
        if (periods[idx]) {
            activePeriod = periods[idx];
            applyCurrentSelection(true);
        }
    });

    elPrevBtn.addEventListener("click", () => {
        stopPlayback();
        const idx = periods.indexOf(activePeriod);
        if (idx > 0) {
            activePeriod = periods[idx - 1];
            applyCurrentSelection(true);
        }
    });

    elNextBtn.addEventListener("click", () => {
        stopPlayback();
        const idx = periods.indexOf(activePeriod);
        if (idx < periods.length - 1) {
            activePeriod = periods[idx + 1];
            applyCurrentSelection(true);
        }
    });

    elPlayBtn.addEventListener("click", () => {
        if (playTimer) {
            stopPlayback();
            return;
        }
        if (periods.length < 2) return;
        elPlayBtn.innerHTML = "&#10074;&#10074;";
        playTimer = setInterval(() => {
            const idx = periods.indexOf(activePeriod);
            const nextIdx = (idx + 1) % periods.length;
            activePeriod = periods[nextIdx];
            applyCurrentSelection(true);
        }, 1400);
    });

    elChartKec.addEventListener("change", () => {
        selectedChartTarget = elChartKec.value;
        renderTrendChart();
    });

    elCsvFile.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = parseCsvLines(text);
            if (!parsed.length) {
                notify("File CSV kosong atau format tidak valid.", "error");
                return;
            }
            const map = new Map();
            let csvPeriode = "";
            let csvSumber = "";
            let csvSim = false;
            parsed.forEach((r) => {
                const kd = r.kdcpum || sortedKec.find((k) => k.nama.toLowerCase() === (r.nama_kecamatan || "").toLowerCase())?.kdcpum;
                if (!kd) return;
                if (r.periode) csvPeriode = r.periode;
                if (r.sumber) csvSumber = r.sumber;
                if (String(r.is_simulasi).toLowerCase() === "true") csvSim = true;
                map.set(kd, {
                    suhu_rata2_c: Number(r.suhu_rata2_c),
                    curah_hujan_mm: Number(r.curah_hujan_mm ?? 0)
                });
            });
            if (!map.size) {
                notify("Tidak ada kode kecamatan yang cocok dalam CSV.", "error");
                return;
            }
            if (csvPeriode) elInputPeriode.value = csvPeriode;
            if (csvSumber) elInputSumber.value = csvSumber;
            elInputSim.checked = csvSim;
            renderBatchInputs(map);
            notify(`Berhasil memuat ${map.size} baris dari CSV. Klik Simpan untuk menerapkan.`, "success");
        } catch (err) {
            notify(`Gagal membaca CSV: ${err.message}`, "error");
        } finally {
            elCsvFile.value = "";
        }
    });

    elFillSimBtn.addEventListener("click", () => {
        const latestPeriod = periods[periods.length - 1];
        const latestMap = new Map(getRowsForPeriod(latestPeriod).map((r) => [r.kdcpum, r]));
        const simMap = new Map();
        sortedKec.forEach((k, idx) => {
            const base = latestMap.get(k.kdcpum);
            const baseSuhu = base ? Number(base.suhu_rata2_c) : 27.5;
            const baseHujan = base ? Number(base.curah_hujan_mm) : 160;
            const deltaSuhu = ((idx % 5) - 1.5) * 0.18 + 0.35;
            const deltaHujan = ((idx % 4) - 1) * 14 + 20;
            simMap.set(k.kdcpum, {
                suhu_rata2_c: Number((baseSuhu + deltaSuhu).toFixed(2)),
                curah_hujan_mm: Math.max(0, Number((baseHujan + deltaHujan).toFixed(1)))
            });
        });
        elInputSim.checked = true;
        elInputSumber.value = "Simulasi Demo Presentasi";
        renderBatchInputs(simMap);
        notify("Nilai simulasi 20 kecamatan terisi. Periksa lalu klik Simpan.", "info");
    });

    elFetchEra5Btn.addEventListener("click", async () => {
        const ym = elInputPeriode.value;
        if (!ym || !/^\d{4}-\d{2}$/.test(ym)) {
            notify("Pilih periode (YYYY-MM) terlebih dahulu.", "error");
            return;
        }
        const [tahun, bulan] = ym.split("-").map(Number);
        const startDate = `${tahun}-${String(bulan).padStart(2, "0")}-01`;
        const lastDay = new Date(tahun, bulan, 0).getDate();
        const endDate = `${tahun}-${String(bulan).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

        const lats = sortedKec.map((k) => k.centroid.lat).join(",");
        const lons = sortedKec.map((k) => k.centroid.lon).join(",");
        const url =
            `https://archive-api.open-meteo.com/v1/archive` +
            `?latitude=${lats}&longitude=${lons}` +
            `&start_date=${startDate}&end_date=${endDate}` +
            `&daily=temperature_2m_mean,precipitation_sum&timezone=Asia%2FJakarta`;

        elFetchEra5Btn.disabled = true;
        elFetchEra5Btn.textContent = "Memuat...";
        try {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            const arr = Array.isArray(json) ? json : [json];

            const fetchedMap = new Map();
            let validCount = 0;
            let partial = false;

            sortedKec.forEach((k, idx) => {
                const rec = arr[idx]?.daily;
                if (!rec) return;
                const temps = (rec.temperature_2m_mean || []).filter((v) => v !== null);
                const rains = (rec.precipitation_sum || []).filter((v) => v !== null);
                if (temps.length) {
                    validCount += 1;
                    if (temps.length < lastDay) partial = true;
                    fetchedMap.set(k.kdcpum, {
                        suhu_rata2_c: Number((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(2)),
                        curah_hujan_mm: rains.length ? Number(rains.reduce((a, b) => a + b, 0).toFixed(1)) : 0
                    });
                }
            });

            if (!validCount) {
                notify(`Data ERA5-Land untuk ${ym} belum tersedia. Gunakan Isi Simulasi Cepat.`, "error");
                return;
            }

            elInputSumber.value = partial
                ? "ERA5-Land Parsial (Open-Meteo)"
                : "ERA5-Land (Open-Meteo Archive)";
            elInputSim.checked = partial;
            renderBatchInputs(fetchedMap);
            notify(
                `Berhasil menarik data ERA5-Land ${ym} (${validCount}/20 kecamatan)${partial ? " - data parsial, ditandai SIMULASI" : ""}.`,
                "success"
            );
        } catch (err) {
            notify(`Gagal menarik Open-Meteo: ${err.message}`, "error");
        } finally {
            elFetchEra5Btn.disabled = false;
            elFetchEra5Btn.textContent = "Tarik ERA5-Land";
        }
    });

    elSaveBatchBtn.addEventListener("click", async () => {
        const periode = elInputPeriode.value;
        if (!periode || !/^\d{4}-\d{2}$/.test(periode)) {
            notify("Format periode harus YYYY-MM.", "error");
            return;
        }
        const sumber = elInputSumber.value.trim() || "Input WebGIS";
        const isSim = elInputSim.checked;

        const rows = [];
        elBatchTbody.querySelectorAll("tr").forEach((tr) => {
            const kdcpum = tr.dataset.kd;
            const kecObj = sortedKec.find((k) => k.kdcpum === kdcpum);
            const suhu = Number(tr.querySelector(".p5-b-suhu")?.value);
            const hujan = Number(tr.querySelector(".p5-b-hujan")?.value);
            if (!kecObj || !Number.isFinite(suhu) || !Number.isFinite(hujan)) return;
            rows.push({
                kdcpum,
                nama_kecamatan: kecObj.nama,
                periode,
                suhu_rata2_c: suhu,
                curah_hujan_mm: hujan,
                sumber,
                is_simulasi: isSim
            });
        });

        if (rows.length < 20) {
            notify("Pastikan seluruh 20 kecamatan terisi angka valid.", "error");
            return;
        }

        elSaveBatchBtn.disabled = true;
        elSaveBatchBtn.textContent = "Menyimpan...";
        try {
            await db.upsertIklimBatch(rows);
            await reloadFromDb(periode, true);
            notify(`Periode ${periode} (20 kecamatan) berhasil disimpan & diterapkan ke peta!`, "success");
        } catch (err) {
            notify(err.message, "error");
        } finally {
            elSaveBatchBtn.disabled = false;
            elSaveBatchBtn.textContent = "Simpan Periode ke Database";
        }
    });

    elEditPeriode.addEventListener("change", syncEditFormFields);
    elEditKec.addEventListener("change", syncEditFormFields);

    elUpdateRowBtn.addEventListener("click", async () => {
        const periode = elEditPeriode.value;
        const kdcpum = elEditKec.value;
        const kecObj = sortedKec.find((k) => k.kdcpum === kdcpum);
        const suhu = Number(elEditSuhu.value);
        const hujan = Number(elEditHujan.value);

        if (!periode || !kecObj || !Number.isFinite(suhu) || !Number.isFinite(hujan)) {
            notify("Isi nilai suhu dan curah hujan yang valid.", "error");
            return;
        }

        try {
            await db.upsertIklimRow({
                kdcpum,
                nama_kecamatan: kecObj.nama,
                periode,
                suhu_rata2_c: suhu,
                curah_hujan_mm: hujan,
                sumber: elEditSumber.value.trim() || "Input WebGIS",
                is_simulasi: elEditSim.checked
            });
            await reloadFromDb(periode, true);
            notify(`Data ${kecObj.nama} (${periode}) diperbarui.`, "success");
        } catch (err) {
            notify(err.message, "error");
        }
    });

    elDeleteRowBtn.addEventListener("click", async () => {
        const periode = elEditPeriode.value;
        const kdcpum = elEditKec.value;
        const found = allRows.find((r) => r.periode === periode && r.kdcpum === kdcpum);
        if (!found) return;

        if (!window.confirm(`Hapus data iklim ${found.nama_kecamatan} untuk periode ${periode}?`)) return;
        try {
            await db.deleteIklimRow(found.id);
            await reloadFromDb(periode, true);
            notify(`Baris ${found.nama_kecamatan} (${periode}) dihapus.`, "success");
        } catch (err) {
            notify(err.message, "error");
        }
    });

    elDeletePeriodBtn.addEventListener("click", async () => {
        const periode = elEditPeriode.value;
        if (!periode) return;
        if (periods.length <= 1) {
            notify("Minimal harus tersisa 1 periode aktif.", "error");
            return;
        }
        if (!window.confirm(`Hapus seluruh data 20 kecamatan untuk periode ${periode}?`)) return;
        try {
            await db.deleteIklimPeriode(periode);
            await reloadFromDb(null, true);
            notify(`Seluruh periode ${periode} berhasil dihapus.`, "success");
        } catch (err) {
            notify(err.message, "error");
        }
    });

    return {
        init: () => reloadFromDb("2026-09", false),
        reload: () => reloadFromDb(activePeriod, false),
        getActiveState: () => ({
            periode: activePeriod,
            indicator: activeIndicator,
            rows: getRowsForPeriod(activePeriod)
        })
    };
}
