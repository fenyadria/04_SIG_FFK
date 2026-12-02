import { DATA_SOURCES_TABLE } from "./config.js";
import { escapeHtml } from "./popups.js";
import { labelKelasPrioritas } from "./symbology.js";

// ============================================================================
// Panel Ringkasan DSS, Top 5 Kecamatan Prioritas, & Daftar Sumber Data (P1-P6)
// ============================================================================

export function initDssPanel({
    container,
    kecamatanFeatures,
    connectionMode,
    db,
    onZoomKecamatan,
    notify
}) {
    const top5 = [...kecamatanFeatures]
        .map((f) => f.properties)
        .sort((a, b) => Number(b.skor_rth) - Number(a.skor_rth))
        .slice(0, 5);

    const sourcesHtml = DATA_SOURCES_TABLE.map(
        (s) => `
        <div class="source-card">
            <div class="source-head">
                <strong>${escapeHtml(s.nama)}</strong>
                <span class="pill-info">${escapeHtml(s.slot)}</span>
            </div>
            <div class="source-meta">
                ${escapeHtml(s.instansi)} &bull; Tahun ${escapeHtml(s.tahun)} &bull; ${escapeHtml(s.format)} (${escapeHtml(s.resolusi)})
            </div>
            <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="source-link">
                ${escapeHtml(s.url)}
            </a>
        </div>`
    ).join("");

    container.innerHTML = `
        <div class="panel-section">
            <h3>Sistem Pendukung Keputusan (DSS)</h3>
            <div class="dss-card">
                <div class="dss-item">
                    <strong>Masalah Nyata</strong>
                    <p>Tingginya suhu permukaan lahan (Urban Heat Island) dan defisit tutupan vegetasi di kecamatan berpenduduk padat Kota Bandar Lampung.</p>
                </div>
                <div class="dss-item">
                    <strong>Pengambil Keputusan</strong>
                    <p><strong>Dinas Lingkungan Hidup (DLH)</strong> &amp; <strong>Bappeda Kota Bandar Lampung</strong> untuk prioritas pengadaan/penambahan RTH per kecamatan.</p>
                </div>
                <div class="dss-item">
                    <strong>Metode Analisis Spasial</strong>
                    <p>Weighted Overlay (LST, NDBI, Kepadatan Penduduk, NDVI) + Hitungan Point-in-Polygon RTH per kecamatan + Buffer Radius Layanan RTH.</p>
                </div>
                <div class="dss-item">
                    <strong>Transparansi Data</strong>
                    <p>Sistem Referensi: <code>EPSG:4326 (WGS 84)</code>. Data uji/proyeksi non-observasi selalu ditandai dengan badge <span class="badge-sim">SIMULASI</span>.</p>
                </div>
            </div>
        </div>

        <div class="panel-section">
            <h4>Top 5 Kecamatan Prioritas Penambahan RTH</h4>
            <p class="help-text">Klik baris kecamatan untuk zoom ke lokasi pada peta.</p>
            <div class="table-scroll-md">
                <table class="mini-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Kecamatan</th>
                            <th>Skor P4</th>
                            <th>LST (&deg;C)</th>
                            <th>Prioritas</th>
                        </tr>
                    </thead>
                    <tbody id="dss-top5-tbody">
                        ${top5
                            .map(
                                (p, i) => `
                            <tr class="clickable-row" data-kd="${escapeHtml(p.kdcpum)}">
                                <td>${i + 1}</td>
                                <td><strong>${escapeHtml(p.nama_kecamatan)}</strong></td>
                                <td>${Number(p.skor_rth).toFixed(4)}</td>
                                <td>${Number(p.lst_mean).toFixed(1)}</td>
                                <td>${escapeHtml(labelKelasPrioritas(p.skor_rth))}</td>
                            </tr>`
                            )
                            .join("")}
                    </tbody>
                </table>
            </div>
        </div>

        <div class="panel-section">
            <h4>Daftar Sumber Data (Terbuka, Digitasi, Dinamis)</h4>
            <div class="source-list">${sourcesHtml}</div>
        </div>

        ${
            connectionMode === "local"
                ? `
        <div class="panel-section">
            <button type="button" id="dss-reset-local-btn" class="btn-danger-outline btn-block">
                Reset Perubahan Preview Lokal ke Seed Awal
            </button>
        </div>`
                : ""
        }
    `;

    container.querySelector("#dss-top5-tbody")?.addEventListener("click", (e) => {
        const tr = e.target.closest("tr[data-kd]");
        if (tr && onZoomKecamatan) {
            onZoomKecamatan(tr.dataset.kd);
        }
    });

    container.querySelector("#dss-reset-local-btn")?.addEventListener("click", () => {
        if (!window.confirm("Kembalikan seluruh data iklim & titik RTH lokal ke data awal?")) return;
        db.resetLocalDemoData();
        notify("Data lokal direset. Memuat ulang halaman...", "info");
        setTimeout(() => window.location.reload(), 600);
    });
}
