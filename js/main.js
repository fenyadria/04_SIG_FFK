import { LAYER_METADATA, P3_METRICS, P5_INDICATORS } from "./config.js";
import * as db from "./db.js";
import { hitungEqualInterval, hitungJenks } from "./classification.js";
import {
    gayaJalanPendukung,
    gayaTitikRth,
    getColorTipologi,
    getPaletP3,
    PALET_HUJAN_5,
    PALET_PRIORITAS,
    PALET_SUHU_5,
    warnaJenksAtauEqual,
    warnaTutupanLahan
} from "./symbology.js";
import {
    pasangPopupIklimP5,
    pasangPopupJalan,
    pasangPopupP3,
    pasangPopupPrioritasRTH,
    pasangPopupTipologi,
    pasangPopupTitikRth,
    pasangPopupTutupan
} from "./popups.js";
import {
    BLOK_LEGENDA,
    buatHtmlLegendaIklimP5,
    buatHtmlLegendaP3,
    buatHtmlLegendaP4,
    pasangLegendaDinamis
} from "./legend.js";
import { initP5Panel } from "./p5Panel.js";
import { initRthCrudPanel } from "./rthCrudPanel.js";
import { initSpatialPanel } from "./spatialPanel.js";
import { initDssPanel } from "./dssPanel.js";

// ============================================================================
// Titik Masuk Utama WebGIS Prioritas RTH & Iklim Mikro Kota Bandar Lampung
// ============================================================================

function notify(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
        el.remove();
    }, 3600);
}

function setupSidebarTabs() {
    const tabBtns = document.querySelectorAll(".tab-btn");
    const tabPanes = document.querySelectorAll(".tab-pane");
    const sidebar = document.getElementById("sidebar");
    const toggleBtn = document.getElementById("sidebar-toggle");

    function switchTab(tabId) {
        tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
        tabPanes.forEach((p) => p.classList.toggle("active", p.id === tabId));
        if (sidebar?.classList.contains("collapsed")) {
            sidebar.classList.remove("collapsed");
        }
    }

    tabBtns.forEach((btn) => {
        btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    toggleBtn?.addEventListener("click", () => {
        sidebar?.classList.toggle("collapsed");
        setTimeout(() => map.invalidateSize(), 220);
    });

    return { switchTab };
}

const map = L.map("map").setView([-5.429, 105.262], 12);

// Urutan Pane Tegas agar Layer Saling Bertumpuk Rapi
map.createPane("paneTutupan").style.zIndex = 410;
map.createPane("paneTipologi").style.zIndex = 415;
map.createPane("paneP3").style.zIndex = 420;
map.createPane("panePrioritas").style.zIndex = 425;
map.createPane("paneP5").style.zIndex = 430;
map.createPane("paneJalan").style.zIndex = 440;
map.createPane("paneBatas").style.zIndex = 450;
map.createPane("paneBuffer").style.zIndex = 455;
map.createPane("paneTitik").style.zIndex = 460;

// Basemap Switcher (3 pilihan)
const basemapOsm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);

const basemapCarto = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap &copy; CARTO"
});

const basemapEsri = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri"
    }
);

const baseMaps = {
    OpenStreetMap: basemapOsm,
    "CartoDB Positron (Terang)": basemapCarto,
    "Esri World Imagery (Satelit)": basemapEsri
};

L.control.layers(baseMaps, null, { position: "topright", collapsed: true }).addTo(map);

// Unsur Kartografis Wajib: Skala, Arah Utara, dan Koordinat EPSG:4326
L.control.scale({ metric: true, imperial: false, position: "bottomright" }).addTo(map);

const northControl = L.control({ position: "topleft" });
northControl.onAdd = function () {
    const div = L.DomUtil.create("div", "north-arrow-box");
    div.title = "Arah Utara Peta (EPSG:4326)";
    div.innerHTML = `
        <svg width="26" height="32" viewBox="0 0 26 32" aria-label="Arah Utara">
            <text x="13" y="9" text-anchor="middle" font-size="9" font-weight="800" fill="#0f172a">U</text>
            <polygon points="13,11 19,28 13,24" fill="#1e3a8a"/>
            <polygon points="13,11 7,28 13,24" fill="#cbd5e1" stroke="#1e3a8a" stroke-width="0.8"/>
        </svg>
    `;
    return div;
};
northControl.addTo(map);

const coordControl = L.control({ position: "bottomright" });
coordControl.onAdd = function () {
    const div = L.DomUtil.create("div", "coord-readout-box");
    div.textContent = "-5.42900, 105.26200 | EPSG:4326";
    return div;
};
coordControl.addTo(map);

map.on("mousemove", (e) => {
    const el = document.querySelector(".coord-readout-box");
    if (el) {
        el.textContent = `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)} | EPSG:4326`;
    }
});

(async function initWebGIS() {
    const { switchTab } = setupSidebarTabs();

    try {
        const dbStatus = await db.initDb();
        const badgeEl = document.getElementById("db-mode-badge");
        if (badgeEl) {
            badgeEl.textContent = dbStatus.label;
            badgeEl.classList.add(dbStatus.mode === "supabase" ? "is-online" : "is-local");
        }

        const [kecGeoJSON, rthGeoJSON] = await Promise.all([
            db.fetchKecamatanGeoJSON(),
            db.fetchTitikRthGeoJSON()
        ]);

        const kecFeatures = kecGeoJSON.features || [];

        // State Klasifikasi Dinamis
        let activeP3Metric = "ndvi_mean";
        let p3ClassInfo = { breaks: [] };
        let p4ClassInfo = { breaks: [] };
        let p5State = {
            periode: "2026-09",
            indicator: "suhu_rata2_c",
            breaks: [],
            hasSimulasi: false,
            sumberSummary: ""
        };

        // Hitung Jenks untuk P4
        p4ClassInfo = hitungJenks(
            kecFeatures.map((f) => f.properties.skor_rth),
            5,
            PALET_PRIORITAS
        );
        BLOK_LEGENDA.p4_prioritas = buatHtmlLegendaP4(p4ClassInfo);

        // Hitung Jenks untuk P3 awal
        function recomputeP3(metricKey) {
            activeP3Metric = metricKey;
            p3ClassInfo = hitungJenks(
                kecFeatures.map((f) => f.properties[metricKey]),
                5,
                getPaletP3(metricKey)
            );
            BLOK_LEGENDA.p3_kuantitatif = buatHtmlLegendaP3(metricKey, p3ClassInfo);
        }
        recomputeP3(activeP3Metric);

        // Definisi Layer P1-P6
        const p1Batas = L.geoJSON(kecGeoJSON, {
            pane: "paneBatas",
            interactive: false,
            style: {
                color: "#1e293b",
                weight: 2,
                fillOpacity: 0
            }
        });

        const p2Tutupan = L.geoJSON(null, {
            pane: "paneTutupan",
            onEachFeature: pasangPopupTutupan,
            style: (feature) => ({
                stroke: true,
                color: "rgba(0,0,0,0.15)",
                weight: 0.4,
                fillColor: warnaTutupanLahan(feature.properties || {}),
                fillOpacity: 0.78
            })
        });
        let tutupanLoaded = false;

        const p2Tipologi = L.geoJSON(kecGeoJSON, {
            pane: "paneTipologi",
            onEachFeature: pasangPopupTipologi,
            style: (feature) => ({
                color: "#ffffff",
                weight: 1.2,
                fillColor: getColorTipologi(feature.properties?.Tipologi),
                fillOpacity: 0.72
            })
        });

        const p3Kuantitatif = L.geoJSON(kecGeoJSON, {
            pane: "paneP3",
            onEachFeature: (ft, lyr) => pasangPopupP3(ft, lyr, activeP3Metric),
            style: (feature) => ({
                color: "#ffffff",
                weight: 1.2,
                fillColor: warnaJenksAtauEqual(feature.properties?.[activeP3Metric], p3ClassInfo.breaks),
                fillOpacity: 0.78
            })
        });

        const p4Prioritas = L.geoJSON(kecGeoJSON, {
            pane: "panePrioritas",
            onEachFeature: pasangPopupPrioritasRTH,
            style: (feature) => ({
                color: "#64748b",
                weight: 1,
                fillColor: warnaJenksAtauEqual(feature.properties?.skor_rth, p4ClassInfo.breaks),
                fillOpacity: 0.78
            })
        });

        const p5Iklim = L.geoJSON(null, {
            pane: "paneP5",
            onEachFeature: pasangPopupIklimP5,
            style: (feature) => ({
                color: "#ffffff",
                weight: 1.2,
                fillColor: warnaJenksAtauEqual(feature.properties?.[p5State.indicator], p5State.breaks),
                fillOpacity: 0.8
            })
        });

        const bufferLayerGroup = L.layerGroup().addTo(map);

        const p6TitikRth = L.geoJSON(null, {
            pane: "paneTitik",
            pointToLayer: (feature, latlng) =>
                L.circleMarker(latlng, {
                    pane: "paneTitik",
                    ...gayaTitikRth(feature.properties || {})
                }),
            onEachFeature: (ft, lyr) =>
                pasangPopupTitikRth(ft, lyr, {
                    onEdit: (feature) => {
                        switchTab("tab-rth");
                        rthPanel.startEdit(feature);
                    },
                    onDelete: async (feature) => {
                        await rthPanel.handleDelete(feature);
                    },
                    onBuffer: (lon, lat, nama) => {
                        switchTab("tab-spatial");
                        spatialPanel.triggerBufferAt(lon, lat, nama);
                    }
                })
        });
        p6TitikRth.addData(rthGeoJSON);

        const jalanCanvas = L.canvas({ padding: 0.5 });
        const p6Jalan = L.geoJSON(null, {
            pane: "paneJalan",
            renderer: jalanCanvas,
            onEachFeature: pasangPopupJalan,
            style: (feature) => ({
                pane: "paneJalan",
                ...gayaJalanPendukung(feature.properties || {})
            })
        });
        let jalanLoaded = false;

        const layerRegistry = {
            p1_batas: p1Batas,
            p2_tutupan: p2Tutupan,
            p2_tipologi: p2Tipologi,
            p3_kuantitatif: p3Kuantitatif,
            p4_prioritas: p4Prioritas,
            p5_iklim: p5Iklim,
            p6_titik_rth: p6TitikRth,
            p6_jalan: p6Jalan
        };

        const legendaCtrl = pasangLegendaDinamis(map, layerRegistry);

        // Mode Klik Peta Terpadu (RTH Pick vs Buffer Click)
        function setPickModeExternal(mode) {
            const mapEl = document.getElementById("map");
            const bannerEl = document.getElementById("pick-banner");
            if (!mode) {
                mapEl?.classList.remove("pick-cursor");
                if (bannerEl) bannerEl.style.display = "none";
                return;
            }
            mapEl?.classList.add("pick-cursor");
            map.closePopup();
            if (bannerEl) {
                bannerEl.style.display = "block";
                bannerEl.textContent =
                    mode === "rth"
                        ? "Mode Pilih Titik RTH: Klik lokasi pada peta"
                        : "Mode Buffer Spasial: Klik pusat zona layanan pada peta";
            }
            if (mode === "rth") spatialPanel?.cancelPickMode();
            if (mode === "buffer") rthPanel?.cancelPickMode();
        }

        function zoomToKecamatan(kdcpum) {
            const target = kecFeatures.find((f) => f.properties.kdcpum === kdcpum);
            if (!target) return;
            const bounds = L.geoJSON(target).getBounds();
            if (bounds.isValid()) {
                map.fitBounds(bounds, { padding: [32, 32] });
            }
        }

        // Bangun Tab Layer P1-P6 di Sidebar
        const tabLayersEl = document.getElementById("tab-layers");
        tabLayersEl.innerHTML = `
            <div class="panel-section">
                <div class="panel-header-row">
                    <h3>Katalog Layer Peta (P1&ndash;P6)</h3>
                    <button type="button" id="reset-layers-btn" class="btn-secondary btn-sm">Default</button>
                </div>
                <p class="help-text">Aktifkan layer di bawah ini. Legenda, satuan, metode klasifikasi, dan sumber otomatis menyesuaikan.</p>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p1_batas" checked />
                        <div>
                            <div class="layer-title"><span class="badge-p">P1</span> Batas 20 Kecamatan</div>
                            <div class="layer-sub">BIG Ina-Geoportal (2026)</div>
                        </div>
                    </label>
                </div>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p2_tutupan" />
                        <div>
                            <div class="layer-title"><span class="badge-p">P1/P2</span> Tutupan Lahan (8 Kelas)</div>
                            <div class="layer-sub">Esri Sentinel-2 10m (2025) &bull; Korokromatik</div>
                        </div>
                    </label>
                </div>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p2_tipologi" />
                        <div>
                            <div class="layer-title"><span class="badge-p">P2</span> Tipologi Kecamatan (6 Kelas)</div>
                            <div class="layer-sub">Tematik Kualitatif (T1&ndash;T6)</div>
                        </div>
                    </label>
                </div>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p3_kuantitatif" />
                        <div>
                            <div class="layer-title"><span class="badge-p">P3</span> Tematik Kuantitatif</div>
                            <div class="layer-sub">Landsat 8/9 &amp; BPS &bull; Natural Breaks (Jenks)</div>
                        </div>
                    </label>
                    <div class="layer-extra">
                        <label class="field-label" for="p3-metric-select">Variabel P3</label>
                        <select id="p3-metric-select" class="input-control">
                            <option value="ndvi_mean">NDVI (Indeks Vegetasi)</option>
                            <option value="ndbi_mean">NDBI (Lahan Terbangun)</option>
                            <option value="kepadatan_km2">Kepadatan Penduduk (jiwa/km&sup2;)</option>
                            <option value="lst_mean">LST (Suhu Permukaan &deg;C)</option>
                        </select>
                    </div>
                </div>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p4_prioritas" checked />
                        <div>
                            <div class="layer-title"><span class="badge-p">P4</span> Prioritas Penambahan RTH</div>
                            <div class="layer-sub">Weighted Overlay &bull; Jenks 5 Kelas</div>
                        </div>
                    </label>
                </div>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p5_iklim" />
                        <div>
                            <div class="layer-title"><span class="badge-p">P5</span> Iklim Dinamis Bulanan</div>
                            <div class="layer-sub">ERA5-Land + CRUD Web &bull; Equal Interval</div>
                        </div>
                    </label>
                    <div class="layer-extra">
                        <button type="button" id="goto-p5-btn" class="btn-secondary btn-sm btn-block">
                            Buka Slider &amp; Input P5 Dinamis
                        </button>
                    </div>
                </div>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p6_titik_rth" checked />
                        <div>
                            <div class="layer-title"><span class="badge-p">P6</span> Titik RTH Eksisting &amp; Baru</div>
                            <div class="layer-sub">Ekstraksi + Digitasi Mandiri (CRUD)</div>
                        </div>
                    </label>
                </div>

                <div class="layer-item">
                    <label class="layer-item-top">
                        <input type="checkbox" data-layer-key="p6_jalan" />
                        <div>
                            <div class="layer-title"><span class="badge-p">P6</span> Jaringan Jalan Pendukung</div>
                            <div class="layer-sub">OpenStreetMap (13.484 ruas, lazy-load)</div>
                        </div>
                    </label>
                </div>
            </div>
        `;

        function syncLayerCheckboxes() {
            tabLayersEl.querySelectorAll("input[data-layer-key]").forEach((cb) => {
                const lyr = layerRegistry[cb.dataset.layerKey];
                cb.checked = Boolean(lyr && map.hasLayer(lyr));
            });
            legendaCtrl.renderLegenda();
        }

        async function setLayerVisible(key, visible) {
            const lyr = layerRegistry[key];
            if (!lyr) return;

            if (visible) {
                if (key === "p2_tutupan" && !tutupanLoaded) {
                    notify("Memuat layer Tutupan Lahan...", "info");
                    const res = await fetch("data/p1_tutupan_lahan.geojson");
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    p2Tutupan.addData(await res.json());
                    tutupanLoaded = true;
                }
                if (key === "p6_jalan" && !jalanLoaded) {
                    notify("Memuat jaringan jalan pendukung (13.484 ruas)...", "info");
                    const res = await fetch("data/p6_jalan_pendukung.geojson");
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    p6Jalan.addData(await res.json());
                    jalanLoaded = true;
                }
                if (!map.hasLayer(lyr)) {
                    lyr.addTo(map);
                }
            } else if (map.hasLayer(lyr)) {
                map.removeLayer(lyr);
            }
            syncLayerCheckboxes();
        }

        tabLayersEl.addEventListener("change", async (e) => {
            const cb = e.target.closest("input[data-layer-key]");
            if (cb) {
                try {
                    await setLayerVisible(cb.dataset.layerKey, cb.checked);
                } catch (err) {
                    cb.checked = false;
                    notify(`Gagal memuat layer ${cb.dataset.layerKey}: ${err.message}`, "error");
                }
                return;
            }

            if (e.target && e.target.id === "p3-metric-select") {
                recomputeP3(e.target.value);
                p3Kuantitatif.clearLayers();
                p3Kuantitatif.addData(kecGeoJSON);
                if (!map.hasLayer(p3Kuantitatif)) {
                    await setLayerVisible("p3_kuantitatif", true);
                } else {
                    legendaCtrl.renderLegenda();
                }
                notify(`P3 diubah ke ${P3_METRICS[e.target.value].label}`, "info");
            }
        });

        tabLayersEl.querySelector("#goto-p5-btn")?.addEventListener("click", async () => {
            switchTab("tab-p5");
            await setLayerVisible("p4_prioritas", false);
            await setLayerVisible("p5_iklim", true);
        });

        tabLayersEl.querySelector("#reset-layers-btn")?.addEventListener("click", async () => {
            for (const key of Object.keys(layerRegistry)) {
                const shouldOn = key === "p1_batas" || key === "p4_prioritas" || key === "p6_titik_rth";
                await setLayerVisible(key, shouldOn);
            }
        });

        // Inisialisasi 4 Panel Interaktif
        const spatialPanel = initSpatialPanel({
            container: document.getElementById("tab-spatial"),
            map,
            bufferLayerGroup,
            db,
            onZoomKecamatan: zoomToKecamatan,
            notify,
            setPickModeExternal
        });

        const rthPanel = initRthCrudPanel({
            container: document.getElementById("tab-rth"),
            map,
            db,
            notify,
            setPickModeExternal,
            onRthChanged: async () => {
                const updatedFc = await db.fetchTitikRthGeoJSON();
                p6TitikRth.clearLayers();
                p6TitikRth.addData(updatedFc);
                if (!map.hasLayer(p6TitikRth)) {
                    await setLayerVisible("p6_titik_rth", true);
                }
                await spatialPanel.refreshPointInPolygon();
            }
        });

        const p5Panel = initP5Panel({
            container: document.getElementById("tab-p5"),
            kecamatanFeatures: kecFeatures,
            db,
            notify,
            onStateChange: async ({ periode, indicator, rows, hasSimulasi, activateMapLayer }) => {
                const rowByKd = new Map(rows.map((r) => [r.kdcpum, r]));
                const mergedFeatures = kecFeatures.map((ft) => {
                    const kd = ft.properties.kdcpum;
                    const klim = rowByKd.get(kd);
                    return {
                        ...ft,
                        properties: {
                            ...ft.properties,
                            periode,
                            suhu_rata2_c: klim ? Number(klim.suhu_rata2_c) : null,
                            curah_hujan_mm: klim ? Number(klim.curah_hujan_mm) : null,
                            sumber: klim ? klim.sumber : "Belum tersedia",
                            is_simulasi: klim ? Boolean(klim.is_simulasi) : false
                        }
                    };
                });

                const palet = indicator === "suhu_rata2_c" ? PALET_SUHU_5 : PALET_HUJAN_5;
                const intervalInfo = hitungEqualInterval(
                    mergedFeatures.map((f) => f.properties[indicator]),
                    5,
                    palet
                );

                const distinctSources = Array.from(
                    new Set(rows.map((r) => r.sumber).filter(Boolean))
                );

                p5State = {
                    periode,
                    indicator,
                    breaks: intervalInfo.breaks,
                    hasSimulasi,
                    sumberSummary: distinctSources.join("; ") || P5_INDICATORS[indicator]?.source
                };

                BLOK_LEGENDA.p5_iklim = buatHtmlLegendaIklimP5(p5State);

                p5Iklim.clearLayers();
                p5Iklim.addData({ type: "FeatureCollection", features: mergedFeatures });

                if (activateMapLayer) {
                    // Sembunyikan koroplet statis agar perubahan peta P5 langsung tampak jelas
                    await setLayerVisible("p2_tutupan", false);
                    await setLayerVisible("p2_tipologi", false);
                    await setLayerVisible("p3_kuantitatif", false);
                    await setLayerVisible("p4_prioritas", false);
                    await setLayerVisible("p5_iklim", true);
                } else {
                    legendaCtrl.renderLegenda();
                }
            }
        });

        initDssPanel({
            container: document.getElementById("tab-dss"),
            kecamatanFeatures: kecFeatures,
            connectionMode: dbStatus.mode,
            db,
            onZoomKecamatan: zoomToKecamatan,
            notify
        });

        // Klik Peta untuk Mode Pick RTH atau Mode Buffer Spasial
        map.on("click", (e) => {
            if (rthPanel.handleMapClick(e.latlng)) return;
            if (spatialPanel.handleMapClick(e.latlng)) return;
        });

        // Layer aktif default saat pertama kali dibuka
        p1Batas.addTo(map);
        p4Prioritas.addTo(map);
        p6TitikRth.addTo(map);
        syncLayerCheckboxes();

        const bounds = p1Batas.getBounds();
        if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [18, 18] });
        }

        // Muat data awal panel P5, RTH, & Spasial
        await Promise.all([
            p5Panel.init(),
            rthPanel.refresh(),
            spatialPanel.refreshPointInPolygon()
        ]);

        // Listener metadata layer aktif saat ditambahkan/dihapus manual
        map.on("overlayadd overlayremove", syncLayerCheckboxes);
    } catch (err) {
        console.error(err);
        notify(`Kendala memuat WebGIS: ${err.message}`, "error");
    }
})();