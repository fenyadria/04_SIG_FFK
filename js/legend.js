import { LAYER_METADATA, P3_METRICS, P5_INDICATORS } from "./config.js";

function formatBreakValue(val, decimals = 2) {
    const num = Number(val);
    if (!Number.isFinite(num)) return "-";
    if (decimals === 0) return Math.round(num).toLocaleString("id-ID");
    return num.toFixed(decimals);
}

function renderMetaFooter(meta) {
    if (!meta) return "";
    return `
        <div class="legend-meta">
            <div><strong>Metode:</strong> ${meta.classification}</div>
            <div><strong>Sumber:</strong> ${meta.source} (${meta.year})</div>
        </div>
    `;
}

export function buatHtmlLegendaP3(metricKey, info) {
    const metric = P3_METRICS[metricKey] || P3_METRICS.ndvi_mean;
    const breaks = info?.breaks || [];

    const items = breaks.length
        ? [...breaks]
              .reverse()
              .map(
                  (b) => `
                <div class="legend-item">
                    <span class="swatch" style="background:${b.warna};border:1px solid #94a3b8;"></span>
                    <span>${formatBreakValue(b.bawah, metric.decimals)} &ndash; ${formatBreakValue(b.atas, metric.decimals)}</span>
                </div>`
              )
              .join("")
        : `<div class="legend-item"><span class="swatch" style="background:#cbd5e1;"></span><span>Memuat klasifikasi...</span></div>`;

    return `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P3</span> ${metric.label}</div>
            <div class="legend-unit">Satuan: ${metric.unit}</div>
            ${items}
            <div class="legend-meta">
                <div><strong>Klasifikasi:</strong> ${metric.classification}</div>
                <div><strong>Sumber:</strong> ${metric.source} (${metric.year})</div>
            </div>
        </div>
    `;
}

export function buatHtmlLegendaP4(info) {
    const breaks = info?.breaks || [];
    const labels = ["Sangat Rendah", "Rendah", "Sedang", "Tinggi", "Sangat Tinggi"];

    const items = breaks.length
        ? [...breaks]
              .reverse()
              .map((b, revIdx) => {
                  const classIdx = breaks.length - 1 - revIdx;
                  const lbl = labels[classIdx] || `Kelas ${classIdx + 1}`;
                  return `
                    <div class="legend-item">
                        <span class="swatch" style="background:${b.warna};border:1px solid #94a3b8;"></span>
                        <span>${lbl} (${b.bawah.toFixed(2)} &ndash; ${b.atas.toFixed(2)})</span>
                    </div>`;
              })
              .join("")
        : `<div class="legend-item"><span class="swatch" style="background:#cbd5e1;"></span><span>Memuat klasifikasi...</span></div>`;

    return `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P4</span> Prioritas Penambahan RTH</div>
            <div class="legend-unit">Satuan: Skor Indeks (0,00 &ndash; 1,00)</div>
            ${items}
            ${renderMetaFooter(LAYER_METADATA.p4_prioritas)}
        </div>
    `;
}

export function buatHtmlLegendaIklimP5(info) {
    const ind = P5_INDICATORS[info?.indicator] || P5_INDICATORS.suhu_rata2_c;
    const periode = info?.periode || "-";
    const breaks = info?.breaks || [];
    const simBadge = info?.hasSimulasi
        ? `<span class="badge-sim">SIMULASI</span>`
        : "";

    if (!breaks.length) {
        return `
            <div class="legend-block">
                <div class="legend-title"><span class="badge-p">P5</span> ${ind.shortLabel} (${periode}) ${simBadge}</div>
                <div class="legend-item">
                    <span class="swatch" style="background:#cbd5e1;"></span>
                    <span>Data belum tersedia (${periode})</span>
                </div>
            </div>
        `;
    }

    const items = [...breaks]
        .reverse()
        .map(
            (b) => `
            <div class="legend-item">
                <span class="swatch" style="background:${b.warna};border:1px solid #94a3b8;"></span>
                <span>${formatBreakValue(b.bawah, ind.decimals)} &ndash; ${formatBreakValue(b.atas, ind.decimals)} ${ind.unit}</span>
            </div>`
        )
        .join("");

    return `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P5</span> ${ind.shortLabel} (${periode}) ${simBadge}</div>
            <div class="legend-unit">Satuan: ${ind.unit}</div>
            ${items}
            <div class="legend-meta">
                <div><strong>Klasifikasi:</strong> ${ind.classification}</div>
                <div><strong>Sumber:</strong> ${info.sumberSummary || ind.source}</div>
            </div>
        </div>
    `;
}

export const BLOK_LEGENDA = {
    p1_batas: `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P1</span> Batas 20 Kecamatan</div>
            <div class="legend-item">
                <span class="swatch swatch-line" style="background:#1e293b;height:3px;"></span>
                <span>Batas Administrasi Kecamatan</span>
            </div>
            ${renderMetaFooter(LAYER_METADATA.p1_batas)}
        </div>
    `,
    p2_tutupan: `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P1/P2</span> Tutupan Lahan (8 Kelas)</div>
            <div class="legend-item"><span class="swatch" style="background:#15803d;"></span><span>Vegetasi / Pohon</span></div>
            <div class="legend-item"><span class="swatch" style="background:#84cc16;"></span><span>Padang Rumput</span></div>
            <div class="legend-item"><span class="swatch" style="background:#0d9488;"></span><span>Rawa</span></div>
            <div class="legend-item"><span class="swatch" style="background:#eab308;"></span><span>Lahan Pertanian</span></div>
            <div class="legend-item"><span class="swatch" style="background:#d97706;"></span><span>Lahan Terbuka</span></div>
            <div class="legend-item"><span class="swatch" style="background:#dc2626;"></span><span>Lahan Terbangun</span></div>
            <div class="legend-item"><span class="swatch" style="background:#0284c7;"></span><span>Tubuh Air</span></div>
            <div class="legend-item"><span class="swatch" style="background:#e2e8f0;border:1px solid #94a3b8;"></span><span>Awan</span></div>
            ${renderMetaFooter(LAYER_METADATA.p2_tutupan)}
        </div>
    `,
    p2_tipologi: `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P2</span> Tipologi Kecamatan (6 Kelas)</div>
            <div class="legend-item"><span class="swatch" style="background:#991b1b;"></span><span>T1 - Pusat Perkotaan</span></div>
            <div class="legend-item"><span class="swatch" style="background:#e31a1c;"></span><span>T2 - Perkotaan Padat</span></div>
            <div class="legend-item"><span class="swatch" style="background:#ff7f00;"></span><span>T3 - Perkotaan Berkembang</span></div>
            <div class="legend-item"><span class="swatch" style="background:#a855f7;"></span><span>T4 - Peri-Urban</span></div>
            <div class="legend-item"><span class="swatch" style="background:#33a02c;"></span><span>T5 - Perbukitan dan Vegetasi</span></div>
            <div class="legend-item"><span class="swatch" style="background:#1f78b4;"></span><span>T6 - Pesisir dan Industri</span></div>
            ${renderMetaFooter(LAYER_METADATA.p2_tipologi)}
        </div>
    `,
    p3_kuantitatif: buatHtmlLegendaP3("ndvi_mean", { breaks: [] }),
    p4_prioritas: buatHtmlLegendaP4({ breaks: [] }),
    p5_iklim: buatHtmlLegendaIklimP5({ indicator: "suhu_rata2_c", periode: "2026-09", breaks: [] }),
    p6_titik_rth: `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P6</span> Titik RTH Eksisting &amp; Baru</div>
            <div class="legend-item"><span class="swatch swatch-circle" style="background:#10b981;border:1.5px solid #064e3b;"></span><span>RTH Digitasi Mandiri (30 Lokasi) &amp; Input WebGIS</span></div>
            <div class="legend-item"><span class="swatch swatch-circle" style="background:#f59e0b;border:1.5px solid #78350f;"></span><span>RTH Berlabel SIMULASI</span></div>
            ${renderMetaFooter(LAYER_METADATA.p6_titik_rth)}
        </div>
    `,
    p6_jalan: `
        <div class="legend-block">
            <div class="legend-title"><span class="badge-p">P6</span> Jaringan Jalan Pendukung</div>
            <div class="legend-item"><span class="swatch swatch-line" style="background:#7f1d1d;height:4px;"></span><span>Jalan Utama / Koridor Strategis</span></div>
            <div class="legend-item"><span class="swatch swatch-line" style="background:#ea580c;height:3.5px;"></span><span>Jalan Arteri (Primer)</span></div>
            <div class="legend-item"><span class="swatch swatch-line" style="background:#eab308;height:3px;"></span><span>Jalan Kolektor (Sekunder)</span></div>
            <div class="legend-item"><span class="swatch swatch-line" style="background:#fde047;height:2.5px;border:1px solid #cbd5e1;"></span><span>Jalan Penghubung (Tersier)</span></div>
            <div class="legend-item"><span class="swatch swatch-line" style="background:#64748b;height:2px;"></span><span>Jalan Lokal</span></div>
            <div class="legend-item"><span class="swatch swatch-line" style="background:#cbd5e1;height:1.5px;"></span><span>Jalan Lingkungan</span></div>
            ${renderMetaFooter(LAYER_METADATA.p6_jalan)}
        </div>
    `
};

export function pasangLegendaDinamis(map, layerRegistry) {
    const legend = L.control({ position: "bottomleft" });
    const legendContainer = L.DomUtil.create("div", "legend-box");
    L.DomEvent.disableClickPropagation(legendContainer);
    L.DomEvent.disableScrollPropagation(legendContainer);

    function renderLegenda() {
        const isi = Object.entries(layerRegistry)
            .filter(([, lyr]) => lyr && map.hasLayer(lyr))
            .map(([key]) => BLOK_LEGENDA[key])
            .filter(Boolean)
            .join("");

        legendContainer.innerHTML = `
            <div class="legend-header">
                <strong>Legenda &amp; Metadata Peta</strong>
                <span>EPSG:4326</span>
            </div>
            <div class="legend-body">
                ${isi || '<div class="legend-empty">Belum ada layer aktif. Pilih layer di panel kiri.</div>'}
            </div>
        `;
    }

    legend.onAdd = function () {
        renderLegenda();
        return legendContainer;
    };
    legend.addTo(map);

    return { renderLegenda };
}