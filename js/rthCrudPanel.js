import { escapeHtml } from "./popups.js";

// ============================================================================
// Panel CRUD Titik RTH (P6): Tambah via Klik Peta, Edit, Filter, & Hapus
// ============================================================================

export function initRthCrudPanel({
    container,
    map,
    db,
    onRthChanged,
    notify,
    setPickModeExternal
}) {
    let allFeatures = [];
    let editingId = null;
    let pickMode = false;
    let tempMarker = null;
    let searchTerm = "";
    let sourceFilter = "ALL";

    container.innerHTML = `
        <div class="panel-section">
            <div class="panel-header-row">
                <h3>CRUD Titik RTH (P6)</h3>
                <span id="rth-total-badge" class="pill-info">0 titik</span>
            </div>

            <form id="rth-crud-form">
                <div class="form-row">
                    <label class="field-label" for="rth-nama">Nama RTH / Taman</label>
                    <input id="rth-nama" type="text" class="input-control" placeholder="cth: Taman Kota Enggal Baru" required />
                </div>

                <div class="grid-2">
                    <div class="form-row">
                        <label class="field-label" for="rth-kategori">Kategori</label>
                        <select id="rth-kategori" class="input-control">
                            <option value="Taman Kota">Taman Kota</option>
                            <option value="Hutan Kota">Hutan Kota</option>
                            <option value="Lapangan Publik">Lapangan Publik</option>
                            <option value="RTH Pendidikan / Kampus">RTH Pendidikan / Kampus</option>
                            <option value="Taman Wisata Alam">Taman Wisata Alam</option>
                            <option value="Jalur Hijau">Jalur Hijau</option>
                            <option value="Vegetasi">Vegetasi</option>
                            <option value="Padang Rumput">Padang Rumput</option>
                            <option value="Rawa">Rawa</option>
                        </select>
                    </div>
                    <div class="form-row">
                        <label class="field-label" for="rth-luas">Luas (m&sup2;)</label>
                        <input id="rth-luas" type="number" min="0" step="1" class="input-control" placeholder="Opsional" />
                    </div>
                </div>

                <div class="grid-2">
                    <div class="form-row">
                        <label class="field-label" for="rth-lat">Latitude</label>
                        <input id="rth-lat" type="number" step="0.000001" class="input-control" value="-5.429000" required />
                    </div>
                    <div class="form-row">
                        <label class="field-label" for="rth-lon">Longitude</label>
                        <input id="rth-lon" type="number" step="0.000001" class="input-control" value="105.262000" required />
                    </div>
                </div>

                <button type="button" id="rth-pick-map-btn" class="btn-secondary btn-block" style="margin-bottom:8px;">
                    Pilih Titik di Peta (Klik Peta)
                </button>

                <div class="form-row">
                    <label class="field-label" for="rth-sumber">Sumber Data</label>
                    <input id="rth-sumber" type="text" class="input-control" value="Digitasi Mandiri (WebGIS)" required />
                </div>

                <div class="form-row">
                    <label class="field-label" for="rth-ket">Keterangan</label>
                    <input id="rth-ket" type="text" class="input-control" placeholder="cth: Hasil digitasi citra / usulan RTH" />
                </div>

                <label class="checkbox-row">
                    <input id="rth-simulasi" type="checkbox" />
                    <span>Tandai sebagai data <strong>SIMULASI</strong></span>
                </label>

                <div class="btn-row">
                    <button type="submit" id="rth-submit-btn" class="btn-primary">Tambah Titik RTH</button>
                    <button type="button" id="rth-cancel-btn" class="btn-secondary" style="display:none;">Batal Edit</button>
                </div>
            </form>
        </div>

        <div class="panel-section">
            <div class="panel-header-row">
                <h4>Daftar Titik RTH</h4>
                <select id="rth-filter-sumber" class="input-control input-compact">
                    <option value="ALL">Semua Sumber</option>
                    <option value="DIGITASI">Digitasi / Input Web</option>
                    <option value="EKSTRAKSI">Ekstraksi Sentinel-2</option>
                </select>
            </div>
            <input id="rth-search" type="search" class="input-control" placeholder="Cari nama atau kategori RTH..." style="margin-bottom:8px;" />
            <div id="rth-list" class="item-list"></div>
        </div>
    `;

    const elTotalBadge = container.querySelector("#rth-total-badge");
    const elForm = container.querySelector("#rth-crud-form");
    const elNama = container.querySelector("#rth-nama");
    const elKategori = container.querySelector("#rth-kategori");
    const elLuas = container.querySelector("#rth-luas");
    const elLat = container.querySelector("#rth-lat");
    const elLon = container.querySelector("#rth-lon");
    const elSumber = container.querySelector("#rth-sumber");
    const elKet = container.querySelector("#rth-ket");
    const elSim = container.querySelector("#rth-simulasi");
    const elPickBtn = container.querySelector("#rth-pick-map-btn");
    const elSubmitBtn = container.querySelector("#rth-submit-btn");
    const elCancelBtn = container.querySelector("#rth-cancel-btn");
    const elFilterSumber = container.querySelector("#rth-filter-sumber");
    const elSearch = container.querySelector("#rth-search");
    const elList = container.querySelector("#rth-list");

    function clearTempMarker() {
        if (tempMarker) {
            map.removeLayer(tempMarker);
            tempMarker = null;
        }
    }

    function setPickMode(active) {
        pickMode = active;
        elPickBtn.classList.toggle("btn-active", active);
        elPickBtn.textContent = active
            ? "Mode Aktif: Klik Peta Sekarang (Klik untuk Batal)"
            : "Pilih Titik di Peta (Klik Peta)";
        if (setPickModeExternal) {
            setPickModeExternal(active ? "rth" : null);
        }
    }

    function resetForm() {
        editingId = null;
        elForm.reset();
        elSumber.value = "Digitasi Mandiri (WebGIS)";
        elLat.value = "-5.429000";
        elLon.value = "105.262000";
        elSubmitBtn.textContent = "Tambah Titik RTH";
        elCancelBtn.style.display = "none";
        clearTempMarker();
        setPickMode(false);
    }

    function startEdit(feature) {
        const p = feature.properties || {};
        editingId = p.id;
        elNama.value = p.nama_rth || "";
        elKategori.value = p.kategori || "Taman Kota";
        elLuas.value = p.luas_m2 ?? "";
        elLat.value = Number(p.lat).toFixed(6);
        elLon.value = Number(p.lon).toFixed(6);
        elSumber.value = p.sumber || "Digitasi Mandiri (WebGIS)";
        elKet.value = p.keterangan || "";
        elSim.checked = Boolean(p.is_simulasi);

        elSubmitBtn.textContent = `Simpan Perubahan (#${p.id})`;
        elCancelBtn.style.display = "inline-block";

        map.setView([Number(p.lat), Number(p.lon)], Math.max(map.getZoom(), 15));
    }

    async function handleDelete(feature) {
        const p = feature.properties || {};
        if (!window.confirm(`Hapus titik "${p.nama_rth}"?`)) return;
        try {
            await db.deleteTitikRth(p.id);
            if (editingId === p.id) resetForm();
            await refresh();
            if (onRthChanged) await onRthChanged();
            notify(`Titik "${p.nama_rth}" dihapus.`, "success");
        } catch (err) {
            notify(err.message, "error");
        }
    }

    function renderList() {
        const q = searchTerm.toLowerCase();
        const filtered = allFeatures.filter((ft) => {
            const p = ft.properties || {};
            const isEkstraksi = String(p.sumber || "").toLowerCase().includes("ekstraksi");
            if (sourceFilter === "DIGITASI" && isEkstraksi) return false;
            if (sourceFilter === "EKSTRAKSI" && !isEkstraksi) return false;
            if (q) {
                const hay = `${p.nama_rth} ${p.kategori} ${p.sumber} ${p.keterangan}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        elTotalBadge.textContent = `${allFeatures.length} titik`;

        const slice = filtered.slice(0, 60);
        if (!slice.length) {
            elList.innerHTML = `<div class="empty-state">Tidak ada titik RTH yang cocok dengan filter.</div>`;
            return;
        }

        elList.innerHTML =
            slice
                .map((ft) => {
                    const p = ft.properties;
                    const simBadge = p.is_simulasi ? '<span class="badge-sim">SIMULASI</span>' : "";
                    const isDig = !String(p.sumber || "").toLowerCase().includes("ekstraksi");
                    const digBadge = isDig ? '<span class="badge-dig">Digitasi/Web</span>' : "";
                    return `
                        <div class="list-card" data-rth-id="${p.id}">
                            <div class="list-card-head">
                                <strong>${escapeHtml(p.nama_rth)}</strong>
                                <div>${digBadge}${simBadge}</div>
                            </div>
                            <div class="list-card-meta">
                                ${escapeHtml(p.kategori)} &bull; ${Number(p.lat).toFixed(4)}, ${Number(p.lon).toFixed(4)}
                            </div>
                            <div class="list-card-actions">
                                <button type="button" class="btn-mini" data-action="zoom" data-id="${p.id}">Zoom</button>
                                <button type="button" class="btn-mini" data-action="edit" data-id="${p.id}">Edit</button>
                                <button type="button" class="btn-mini btn-mini-danger" data-action="delete" data-id="${p.id}">Hapus</button>
                            </div>
                        </div>
                    `;
                })
                .join("") +
            (filtered.length > 60
                ? `<div class="list-note">Menampilkan 60 dari ${filtered.length} titik. Gunakan pencarian untuk menyaring.</div>`
                : "");
    }

    async function refresh() {
        const fc = await db.fetchTitikRthGeoJSON();
        allFeatures = fc.features || [];
        renderList();
        return fc;
    }

    elPickBtn.addEventListener("click", () => {
        setPickMode(!pickMode);
    });

    elCancelBtn.addEventListener("click", resetForm);

    elForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const payload = {
            nama_rth: elNama.value.trim(),
            kategori: elKategori.value,
            luas_m2: elLuas.value ? Number(elLuas.value) : null,
            lat: Number(elLat.value),
            lon: Number(elLon.value),
            sumber: elSumber.value.trim() || "Digitasi Mandiri (WebGIS)",
            keterangan: elKet.value.trim(),
            is_simulasi: elSim.checked
        };

        if (!payload.nama_rth || !Number.isFinite(payload.lat) || !Number.isFinite(payload.lon)) {
            notify("Nama RTH dan koordinat valid wajib diisi.", "error");
            return;
        }

        elSubmitBtn.disabled = true;
        try {
            if (editingId !== null) {
                await db.updateTitikRth(editingId, payload);
                notify(`Titik RTH "${payload.nama_rth}" diperbarui.`, "success");
            } else {
                await db.createTitikRth(payload);
                notify(`Titik RTH "${payload.nama_rth}" ditambahkan ke peta & database.`, "success");
            }
            resetForm();
            await refresh();
            if (onRthChanged) await onRthChanged();
        } catch (err) {
            notify(err.message, "error");
        } finally {
            elSubmitBtn.disabled = false;
        }
    });

    elFilterSumber.addEventListener("change", () => {
        sourceFilter = elFilterSumber.value;
        renderList();
    });

    elSearch.addEventListener("input", () => {
        searchTerm = elSearch.value.trim();
        renderList();
    });

    elList.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;
        const id = Number(btn.dataset.id);
        const feat = allFeatures.find((f) => Number(f.properties?.id) === id);
        if (!feat) return;

        const action = btn.dataset.action;
        if (action === "zoom") {
            map.setView([feat.properties.lat, feat.properties.lon], 16);
        } else if (action === "edit") {
            startEdit(feat);
        } else if (action === "delete") {
            await handleDelete(feat);
        }
    });

    return {
        refresh,
        startEdit,
        handleDelete,
        cancelPickMode: () => setPickMode(false),
        handleMapClick(latlng) {
            if (!pickMode) return false;
            elLat.value = latlng.lat.toFixed(6);
            elLon.value = latlng.lng.toFixed(6);
            clearTempMarker();
            tempMarker = L.circleMarker(latlng, {
                radius: 8,
                color: "#0f172a",
                fillColor: "#10b981",
                fillOpacity: 0.9,
                weight: 2
            }).addTo(map);
            setPickMode(false);
            notify(`Koordinat dipilih: ${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}`, "info");
            return true;
        }
    };
}
