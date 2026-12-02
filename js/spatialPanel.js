import { escapeHtml } from "./popups.js";

// Panel Analisis Spasial: Point-in-Polygon & Buffer Radius Layanan RTH

export function initSpatialPanel({
    container,
    map,
    bufferLayerGroup,
    db,
    onZoomKecamatan,
    notify,
    setPickModeExternal
}) {
    let bufferClickMode = false;
    let pipRows = [];

    container.innerHTML = `
        <div class="panel-section">
            <div class="panel-header-row">
                <h3>1. Titik RTH per Kecamatan</h3>
                <button type="button" id="sp-run-pip-btn" class="btn-primary btn-sm">Hitung Spasial</button>
            </div>
            <div class="engine-row">
                <span>Metode: <strong>Point-in-Polygon</strong></span>
                <span id="sp-pip-engine" class="pill-info">-</span>
            </div>

            <div class="summary-grid" id="sp-pip-summary"></div>

            <div class="table-scroll-md">
                <table class="mini-table">
                    <thead>
                        <tr>
                            <th>Kecamatan</th>
                            <th>RTH</th>
                            <th>/km&sup2;</th>
                            <th>Skor P4</th>
                        </tr>
                    </thead>
                    <tbody id="sp-pip-tbody"></tbody>
                </table>
            </div>
        </div>

        <div class="panel-section">
            <div class="panel-header-row">
                <h3>2. Buffer Radius Layanan RTH</h3>
                <button type="button" id="sp-clear-buf-btn" class="btn-secondary btn-sm">Bersihkan</button>
            </div>
            <p class="help-text">
                Klik lokasi di peta (atau tombol <strong>Buffer</strong> pada popup titik RTH) untuk menganalisis jangkauan layanan RTH &amp; irisan kecamatan.
            </p>

            <div class="grid-2">
                <div class="form-row">
                    <label class="field-label" for="sp-radius-select">Radius Layanan</label>
                    <select id="sp-radius-select" class="input-control">
                        <option value="300">300 meter</option>
                        <option value="500">500 meter</option>
                        <option value="1000" selected>1.000 meter (1 km)</option>
                        <option value="1500">1.500 meter (1,5 km)</option>
                        <option value="2000">2.000 meter (2 km)</option>
                    </select>
                </div>
                <div class="form-row" style="display:flex;align-items:flex-end;">
                    <button type="button" id="sp-buf-mode-btn" class="btn-primary btn-block">
                        Klik Peta (Buffer)
                    </button>
                </div>
            </div>

            <div id="sp-buf-result" class="buf-result">
                <div class="empty-state">Belum ada zona buffer aktif.</div>
            </div>
        </div>
    `;

    const elRunPipBtn = container.querySelector("#sp-run-pip-btn");
    const elPipEngine = container.querySelector("#sp-pip-engine");
    const elPipSummary = container.querySelector("#sp-pip-summary");
    const elPipTbody = container.querySelector("#sp-pip-tbody");

    const elRadius = container.querySelector("#sp-radius-select");
    const elBufModeBtn = container.querySelector("#sp-buf-mode-btn");
    const elClearBufBtn = container.querySelector("#sp-clear-buf-btn");
    const elBufResult = container.querySelector("#sp-buf-result");

    function setBufferClickMode(active) {
        bufferClickMode = active;
        elBufModeBtn.classList.toggle("btn-active", active);
        elBufModeBtn.textContent = active ? "Klik Lokasi di Peta..." : "Klik Peta (Buffer)";
        if (setPickModeExternal) {
            setPickModeExternal(active ? "buffer" : null);
        }
    }

    function clearBuffer() {
        bufferLayerGroup.clearLayers();
        elBufResult.innerHTML = `<div class="empty-state">Belum ada zona buffer aktif.</div>`;
    }

    async function refreshPointInPolygon() {
        elRunPipBtn.disabled = true;
        try {
            const res = await db.runPointInPolygon();
            pipRows = res.rows || [];
            elPipEngine.textContent = res.engine || "-";

            const totalRth = pipRows.reduce((s, r) => s + Number(r.jumlah_rth || 0), 0);
            const maxKec = [...pipRows].sort((a, b) => Number(b.jumlah_rth) - Number(a.jumlah_rth))[0];
            const topDefisit = pipRows.find((r) => Number(r.skor_rth) >= 0.75 && Number(r.jumlah_rth) <= 10) || pipRows[0];

            elPipSummary.innerHTML = `
                <div class="stat-box">
                    <span class="stat-lbl">Total Titik RTH</span>
                    <strong class="stat-val">${totalRth}</strong>
                </div>
                <div class="stat-box">
                    <span class="stat-lbl">Terbanyak RTH</span>
                    <strong class="stat-val">${maxKec ? `${escapeHtml(maxKec.nama_kecamatan)} (${maxKec.jumlah_rth})` : "-"}</strong>
                </div>
                <div class="stat-box">
                    <span class="stat-lbl">Prioritas Tertinggi</span>
                    <strong class="stat-val">${topDefisit ? `${escapeHtml(topDefisit.nama_kecamatan)} (${Number(topDefisit.skor_rth).toFixed(2)})` : "-"}</strong>
                </div>
            `;

            elPipTbody.innerHTML = pipRows
                .map(
                    (r) => `
                    <tr class="clickable-row" data-kd="${escapeHtml(r.kdcpum)}" title="${escapeHtml(r.rekomendasi_dss)}">
                        <td>${escapeHtml(r.nama_kecamatan)}</td>
                        <td><strong>${r.jumlah_rth}</strong></td>
                        <td>${Number(r.rth_per_km2 || 0).toFixed(2)}</td>
                        <td>${Number(r.skor_rth || 0).toFixed(3)}</td>
                    </tr>`
                )
                .join("");
        } catch (err) {
            notify(err.message, "error");
        } finally {
            elRunPipBtn.disabled = false;
        }
    }

    async function triggerBufferAt(lon, lat, label = "Titik Uji") {
        const radiusM = Number(elRadius.value) || 1000;
        elBufResult.innerHTML = `<div class="empty-state">Menghitung zona buffer ${radiusM} m...</div>`;

        try {
            const res = await db.runBufferAnalysis(lon, lat, radiusM);
            bufferLayerGroup.clearLayers();

            if (res.buffer_geojson) {
                const bufLayer = L.geoJSON(res.buffer_geojson, {
                    pane: "paneBuffer",
                    style: {
                        color: "#0284c7",
                        weight: 2,
                        dashArray: "6 4",
                        fillColor: "#38bdf8",
                        fillOpacity: 0.22
                    }
                });
                bufLayer.addTo(bufferLayerGroup);

                const centerPin = L.circleMarker([lat, lon], {
                    pane: "paneBuffer",
                    radius: 7,
                    color: "#ffffff",
                    weight: 2,
                    fillColor: "#0284c7",
                    fillOpacity: 1
                }).bindPopup(`<strong>Pusat Buffer (${escapeHtml(label)})</strong><br/>Radius: ${radiusM.toLocaleString("id-ID")} m`);
                centerPin.addTo(bufferLayerGroup);

                (res.titik_dalam_radius || []).forEach((pt) => {
                    L.circleMarker([pt.lat, pt.lon], {
                        pane: "paneBuffer",
                        radius: 6,
                        color: "#facc15",
                        weight: 2,
                        fillColor: "#15803d",
                        fillOpacity: 0.95
                    })
                        .bindPopup(`<strong>${escapeHtml(pt.nama_rth)}</strong><br/>Jarak: ${pt.jarak_m} m`)
                        .addTo(bufferLayerGroup);
                });

                const bounds = bufLayer.getBounds();
                if (bounds.isValid()) {
                    map.fitBounds(bounds, { padding: [36, 36] });
                }
            }

            const kecList = (res.kecamatan_terlayani || [])
                .map(
                    (k) => `
                    <div class="buf-row">
                        <span>${escapeHtml(k.nama_kecamatan)}</span>
                        <span>${k.luas_irisan_km2} km&sup2; (${k.persen_terlayani}%)</span>
                    </div>`
                )
                .join("");

            const ptList = (res.titik_dalam_radius || [])
                .slice(0, 15)
                .map(
                    (pt) => `
                    <div class="buf-row">
                        <span>${escapeHtml(pt.nama_rth)}</span>
                        <span>${pt.jarak_m} m</span>
                    </div>`
                )
                .join("");

            elBufResult.innerHTML = `
                <div class="engine-row">
                    <span>Engine:</span>
                    <span class="pill-info">${escapeHtml(res.engine || "-")}</span>
                </div>
                <div class="summary-grid" style="margin-top:6px;">
                    <div class="stat-box">
                        <span class="stat-lbl">Luas Buffer</span>
                        <strong class="stat-val">${res.luas_buffer_km2} km&sup2;</strong>
                    </div>
                    <div class="stat-box">
                        <span class="stat-lbl">RTH Tercakup</span>
                        <strong class="stat-val">${res.jumlah_rth_dalam_radius} titik</strong>
                    </div>
                </div>
                <div class="buf-subhead">Kecamatan Terlayani (${(res.kecamatan_terlayani || []).length})</div>
                <div class="buf-list">${kecList || '<div class="empty-state">Tidak beririsan dengan kecamatan.</div>'}</div>
                <div class="buf-subhead">Titik RTH Terdekat dalam Radius</div>
                <div class="buf-list">${ptList || '<div class="empty-state">Tidak ada titik RTH dalam radius.</div>'}</div>
            `;
        } catch (err) {
            elBufResult.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
            notify(err.message, "error");
        }
    }

    elRunPipBtn.addEventListener("click", refreshPointInPolygon);
    elBufModeBtn.addEventListener("click", () => setBufferClickMode(!bufferClickMode));
    elClearBufBtn.addEventListener("click", () => {
        setBufferClickMode(false);
        clearBuffer();
    });

    elPipTbody.addEventListener("click", (e) => {
        const tr = e.target.closest("tr[data-kd]");
        if (tr && onZoomKecamatan) {
            onZoomKecamatan(tr.dataset.kd);
        }
    });

    return {
        refreshPointInPolygon,
        triggerBufferAt,
        cancelPickMode: () => setBufferClickMode(false),
        handleMapClick(latlng) {
            if (!bufferClickMode) return false;
            setBufferClickMode(false);
            triggerBufferAt(latlng.lng, latlng.lat, "Titik Klik Peta");
            return true;
        }
    };
}