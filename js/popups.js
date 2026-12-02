import {
    ekstrakNilai,
    FIELD_NAMA_JALAN,
    labelKelasJalan,
    labelKelasPrioritas
} from "./symbology.js";

export function escapeHtml(val) {
    if (val === null || val === undefined) return "";
    return String(val)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatAngka(val, decimals = 2) {
    if (val === null || val === undefined || val === "") return "-";
    const num = Number(val);
    if (!Number.isFinite(num)) return escapeHtml(val);
    if (decimals === 0) return Math.round(num).toLocaleString("id-ID");
    return num.toLocaleString("id-ID", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
}

function renderPopupTable(title, rows, badgeHtml = "") {
    const trs = rows
        .map(
            ([label, nilai, highlight]) => `
            <tr${highlight ? ' style="background:#eff6ff;font-weight:600;"' : ""}>
                <td style="padding:3px 10px 3px 0;color:#475569;white-space:nowrap;">${escapeHtml(label)}</td>
                <td style="padding:3px 0;color:#0f172a;font-weight:${highlight ? "700" : "500"};">${nilai}</td>
            </tr>`
        )
        .join("");

    return `
        <div style="min-width:220px;font-family:inherit;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid #e2e8f0;">
                <strong style="font-size:13px;color:#1e293b;">${escapeHtml(title)}</strong>
                ${badgeHtml}
            </div>
            <table style="width:100%;font-size:12px;border-collapse:collapse;line-height:1.4;">${trs}</table>
        </div>
    `;
}

export function pasangPopup(feature, layer) {
    const props = feature.properties || {};
    const rows = Object.entries(props)
        .filter(([, v]) => v !== null && v !== undefined && v !== "")
        .map(([k, v]) => [k, escapeHtml(v)]);
    if (rows.length) {
        layer.bindPopup(renderPopupTable("Informasi Fitur", rows));
    }
}

export function pasangPopupTutupan(feature, layer) {
    const p = feature.properties || {};
    const html = renderPopupTable("P1/P2 - Tutupan Lahan", [
        ["Kelas Tutupan", escapeHtml(p.TL || p.tl || "-")],
        ["Kode Piksel (DN)", escapeHtml(p.DN ?? "-")],
        ["Luas Total", `${formatAngka(p.luas_ha, 2)} ha`],
        ["Sumber", "Esri Sentinel-2 10m (2025)"]
    ]);
    layer.bindPopup(html);
}

export function pasangPopupTipologi(feature, layer) {
    const p = feature.properties || {};
    const kecamatan = p.NAMOBJ || p.nama_kecamatan || p.WADMKC || "-";
    const luasKm2 = p.luas_km2 ?? p.LUASWH;

    const html = renderPopupTable(`Kecamatan ${kecamatan}`, [
        ["Kode Wilayah", escapeHtml(p.kdcpum || p.KDCPUM || "-")],
        ["Kota / Provinsi", `${escapeHtml(p.WADMKK || "Kota Bandar Lampung")}, ${escapeHtml(p.WADMPR || "Lampung")}`],
        ["Luas Wilayah", `${formatAngka(luasKm2, 2)} km\u00B2`],
        ["Tipologi (P2)", escapeHtml(p.Tipologi || p.tipologi || "-")]
    ]);
    layer.bindPopup(html);
}

export function pasangPopupP3(feature, layer, activeMetric = "ndvi_mean") {
    const p = feature.properties || {};
    const kecamatan = p.NAMOBJ || p.nama_kecamatan || "-";

    const html = renderPopupTable(`P3 - ${kecamatan}`, [
        ["NDVI Rata-rata", formatAngka(p.ndvi_mean, 4), activeMetric === "ndvi_mean"],
        ["NDBI Rata-rata", formatAngka(p.ndbi_mean, 4), activeMetric === "ndbi_mean"],
        ["Kepadatan Penduduk", `${formatAngka(p.kepadatan_km2, 0)} jiwa/km\u00B2`, activeMetric === "kepadatan_km2"],
        ["Jumlah Penduduk", `${formatAngka(p.jumlah_penduduk, 0)} jiwa`, false],
        ["LST Rata-rata", `${formatAngka(p.lst_mean, 2)} \u00B0C`, activeMetric === "lst_mean"],
        ["Luas Wilayah", `${formatAngka(p.luas_km2 ?? p.LUASWH, 2)} km\u00B2`, false]
    ]);
    layer.bindPopup(html);
}

export function pasangPopupPrioritasRTH(feature, layer) {
    const p = feature.properties || {};
    const kecamatan = p.NAMOBJ || p.nama_kecamatan || "-";
    const kelas = labelKelasPrioritas(p.skor_rth);

    const html = renderPopupTable(`P4 Prioritas RTH - ${kecamatan}`, [
        ["Tipologi", escapeHtml(p.Tipologi || p.tipologi || "-")],
        ["Skor Prioritas RTH", `${formatAngka(p.skor_rth, 4)} (${kelas})`, true],
        ["NDVI Rata-rata", formatAngka(p.ndvi_mean, 4)],
        ["NDBI Rata-rata", formatAngka(p.ndbi_mean, 4)],
        ["Kepadatan Penduduk", `${formatAngka(p.kepadatan_km2, 0)} jiwa/km\u00B2`],
        ["Suhu LST Rata-rata", `${formatAngka(p.lst_mean, 2)} \u00B0C`],
        ["Rentang LST (Min–Maks)", `${formatAngka(p.lst_min, 1)} \u2013 ${formatAngka(p.lst_max, 1)} \u00B0C`],
        ["Norm (LST / NDBI)", `${formatAngka(p.norm_lst, 3)} / ${formatAngka(p.norm_ndbi, 3)}`],
        ["Norm (Padat / NDVI)", `${formatAngka(p.norm_padat, 3)} / ${formatAngka(p.norm_ndvi, 3)}`]
    ]);
    layer.bindPopup(html);
}

export function pasangPopupIklimP5(feature, layer) {
    const p = feature.properties || {};
    const kecamatan = p.nama_kecamatan || p.NAMOBJ || "-";
    const isSim = Boolean(p.is_simulasi);
    const badge = isSim
        ? '<span style="background:#fef3c7;color:#92400e;border:1px solid #f59e0b;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;">SIMULASI</span>'
        : "";

    const html = renderPopupTable(
        `P5 Iklim - ${kecamatan}`,
        [
            ["Periode", escapeHtml(p.periode || "-"), true],
            ["Suhu Rata-rata", p.suhu_rata2_c !== null && p.suhu_rata2_c !== undefined ? `${formatAngka(p.suhu_rata2_c, 2)} \u00B0C` : "Belum tersedia"],
            ["Curah Hujan", p.curah_hujan_mm !== null && p.curah_hujan_mm !== undefined ? `${formatAngka(p.curah_hujan_mm, 1)} mm` : "Belum tersedia"],
            ["Sumber Data", escapeHtml(p.sumber || "-")]
        ],
        badge
    );
    layer.bindPopup(html);
}

export function pasangPopupJalan(feature, layer) {
    const p = feature.properties || {};
    const namaJalan = ekstrakNilai(p, FIELD_NAMA_JALAN) || "Ruas Jalan Pendukung";
    const kelasHierarki = labelKelasJalan(p);
    const panjang = p.panjang_m !== undefined && p.panjang_m !== null ? `${formatAngka(p.panjang_m, 0)} m` : "-";

    const html = renderPopupTable("P6 - Jaringan Jalan", [
        ["Nama Jalan", escapeHtml(namaJalan)],
        ["Kelas Hierarki", escapeHtml(kelasHierarki)],
        ["Panjang Segmen", panjang]
    ]);
    layer.bindPopup(html);
}

export function pasangPopupTitikRth(feature, layer, handlers = {}) {
    const p = feature.properties || {};
    const isSim = Boolean(p.is_simulasi);
    const badge = isSim
        ? '<span style="background:#fef3c7;color:#92400e;border:1px solid #f59e0b;padding:1px 6px;border-radius:4px;font-size:10px;font-weight:700;">SIMULASI</span>'
        : "";

    const tableHtml = renderPopupTable(
        p.nama_rth || "Titik RTH",
        [
            ["Kategori", escapeHtml(p.kategori || "-")],
            ["Luas Perkiraan", p.luas_m2 ? `${formatAngka(p.luas_m2, 0)} m\u00B2` : "-"],
            ["Sumber", escapeHtml(p.sumber || "-")],
            ["Koordinat", `${Number(p.lat).toFixed(5)}, ${Number(p.lon).toFixed(5)}`],
            ["Keterangan", escapeHtml(p.keterangan || "-")]
        ],
        badge
    );

    const actionsHtml = `
        <div class="popup-actions" style="display:flex;gap:6px;margin-top:8px;padding-top:6px;border-top:1px solid #e2e8f0;">
            <button type="button" data-rth-action="edit" style="flex:1;padding:4px 8px;font-size:11px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:4px;cursor:pointer;">Edit</button>
            <button type="button" data-rth-action="buffer" style="flex:1;padding:4px 8px;font-size:11px;border:1px solid #0284c7;background:#e0f2fe;color:#0369a1;border-radius:4px;cursor:pointer;">Buffer</button>
            <button type="button" data-rth-action="delete" style="flex:1;padding:4px 8px;font-size:11px;border:1px solid #fca5a5;background:#fef2f2;color:#b91c1c;border-radius:4px;cursor:pointer;">Hapus</button>
        </div>
    `;

    layer.bindPopup(`${tableHtml}${actionsHtml}`);

    layer.on("popupopen", (e) => {
        const container = e.popup.getElement();
        if (!container) return;

        const btnEdit = container.querySelector('[data-rth-action="edit"]');
        const btnBuf = container.querySelector('[data-rth-action="buffer"]');
        const btnDel = container.querySelector('[data-rth-action="delete"]');

        if (btnEdit && handlers.onEdit) {
            btnEdit.onclick = () => {
                layer.closePopup();
                handlers.onEdit(feature);
            };
        }
        if (btnBuf && handlers.onBuffer) {
            btnBuf.onclick = () => {
                layer.closePopup();
                handlers.onBuffer(p.lon, p.lat, p.nama_rth);
            };
        }
        if (btnDel && handlers.onDelete) {
            btnDel.onclick = () => {
                layer.closePopup();
                handlers.onDelete(feature);
            };
        }
    });
}