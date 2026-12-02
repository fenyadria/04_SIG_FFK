import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "./config.js";

// Lapisan Data & Analisis Spasial (Dual Mode: Supabase PostGIS / Preview Lokal)

const LS_IKLIM_KEY = "webgis_bdl_iklim_v1";
const LS_RTH_KEY = "webgis_bdl_titik_rth_v1";

let supabaseClient = null;
let connectionMode = "local";

let cacheKecamatan = null;
let cacheIklimSeed = null;
let cacheRthSeed = null;

function hitungRekomendasiDSS(skor) {
    const s = Number(skor) || 0;
    if (s >= 0.8) return "Prioritas Utama - Intervensi RTH Mendesak";
    if (s >= 0.6) return "Prioritas Tinggi - Tambah Taman & Jalur Hijau";
    if (s >= 0.4) return "Prioritas Sedang - Optimalisasi RTH Eksisting";
    return "Prioritas Rendah - Pertahankan Vegetasi Eksisting";
}

function normalisasiPropertiKecamatan(p = {}, idx = 0) {
    const nama = p.nama_kecamatan || p.NAMOBJ || p.WADMKC || `Kecamatan ${idx + 1}`;
    const kd = p.kdcpum || p.KDCPUM || `18.71.${String(idx + 1).padStart(2, "0")}`;
    const luas = Number(p.luas_km2 ?? p.LUASWH ?? 0);
    const tip = p.tipologi || p.Tipologi || "-";

    return {
        ...p,
        id: p.id ?? idx + 1,
        kdcpum: kd,
        KDCPUM: kd,
        NAMOBJ: nama,
        nama_kecamatan: nama,
        WADMKK: p.WADMKK || "Kota Bandar Lampung",
        WADMPR: p.WADMPR || "Lampung",
        LUASWH: luas,
        luas_km2: luas,
        Tipologi: tip,
        tipologi: tip,
        ndvi_mean: Number(p.ndvi_mean ?? 0),
        ndbi_mean: Number(p.ndbi_mean ?? 0),
        jumlah_penduduk: Number(p.jumlah_penduduk ?? 0),
        kepadatan_km2: Number(p.kepadatan_km2 ?? 0),
        lst_mean: Number(p.lst_mean ?? 0),
        lst_min: Number(p.lst_min ?? 0),
        lst_max: Number(p.lst_max ?? 0),
        norm_lst: Number(p.norm_lst ?? 0),
        norm_ndbi: Number(p.norm_ndbi ?? 0),
        norm_padat: Number(p.norm_padat ?? 0),
        norm_ndvi: Number(p.norm_ndvi ?? 0),
        skor_rth: Number(p.skor_rth ?? 0)
    };
}

function normalisasiFiturRth(ft, idx = 0) {
    const p = ft.properties || {};
    const coords = ft.geometry?.coordinates || [0, 0];
    const lon = Number(p.lon ?? coords[0]);
    const lat = Number(p.lat ?? coords[1]);

    const kategoriMap = {
        vegetasi: "Vegetasi",
        "padang rumput": "Padang Rumput",
        rawa: "Rawa"
    };
    const rawKat = String(p.kategori || p.TL || "Taman Kota").trim();
    const kategori = kategoriMap[rawKat.toLowerCase()] || rawKat;
    const id = Number(p.id ?? idx + 1);
    const nama = p.nama_rth || `RTH ${kategori} #${String(id).padStart(3, "0")}`;

    return {
        type: "Feature",
        geometry: {
            type: "Point",
            coordinates: [lon, lat]
        },
        properties: {
            id,
            nama_rth: nama,
            kategori,
            luas_m2: p.luas_m2 !== undefined && p.luas_m2 !== null && p.luas_m2 !== "" ? Number(p.luas_m2) : null,
            keterangan: p.keterangan ?? (p.DN !== undefined ? `DN=${p.DN}; Kelas=${kategori}` : ""),
            sumber: p.sumber || "Ekstraksi RTH Eksisting (Sentinel-2 / QGIS)",
            is_simulasi: Boolean(p.is_simulasi),
            lat,
            lon,
            created_at: p.created_at || null,
            updated_at: p.updated_at || null
        }
    };
}

export async function initDb() {
    if (isSupabaseConfigured() && typeof window !== "undefined" && window.supabase?.createClient) {
        try {
            const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            const { error } = await client
                .from("kecamatan")
                .select("id", { count: "exact", head: true });
            if (!error) {
                supabaseClient = client;
                connectionMode = "supabase";
                return {
                    mode: "supabase",
                    label: "Supabase PostGIS (Online)"
                };
            }
            console.warn("Supabase fallback ke mode lokal:", error.message);
        } catch (err) {
            console.warn("Koneksi Supabase gagal, fallback ke mode lokal:", err?.message || err);
        }
    }

    supabaseClient = null;
    connectionMode = "local";
    return {
        mode: "local",
        label: "Preview Lokal (GeoJSON + Turf.js)"
    };
}

export function getConnectionMode() {
    return connectionMode;
}

export async function fetchKecamatanGeoJSON() {
    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient.rpc("get_kecamatan_geojson");
        if (error) throw new Error(`Gagal memuat kecamatan dari Supabase: ${error.message}`);
        const fc = typeof data === "string" ? JSON.parse(data) : data;
        cacheKecamatan = {
            type: "FeatureCollection",
            features: (fc.features || []).map((ft, idx) => ({
                ...ft,
                properties: normalisasiPropertiKecamatan(ft.properties, idx)
            }))
        };
        return cacheKecamatan;
    }

    if (!cacheKecamatan) {
        const res = await fetch("data/p2_p4_prioritas_rth.geojson");
        if (!res.ok) throw new Error(`Gagal memuat data/p2_p4_prioritas_rth.geojson (HTTP ${res.status})`);
        const raw = await res.json();
        cacheKecamatan = {
            type: "FeatureCollection",
            features: (raw.features || []).map((ft, idx) => ({
                ...ft,
                properties: normalisasiPropertiKecamatan(ft.properties, idx)
            }))
        };
    }
    return cacheKecamatan;
}

async function getSeedIklimLokal() {
    if (!cacheIklimSeed) {
        const res = await fetch("data/iklim_bulanan_seed.json");
        if (!res.ok) throw new Error(`Gagal memuat data/iklim_bulanan_seed.json (HTTP ${res.status})`);
        cacheIklimSeed = await res.json();
    }
    const stored = localStorage.getItem(LS_IKLIM_KEY);
    if (stored) {
        try {
            return JSON.parse(stored);
        } catch {
            // fallback ke seed jika JSON lokal korup
        }
    }
    const seeded = cacheIklimSeed.map((row, idx) => ({
        id: idx + 1,
        ...row,
        is_simulasi: Boolean(row.is_simulasi)
    }));
    localStorage.setItem(LS_IKLIM_KEY, JSON.stringify(seeded));
    return seeded;
}

function simpanIklimLokal(rows) {
    localStorage.setItem(LS_IKLIM_KEY, JSON.stringify(rows));
}

export async function fetchIklimBulanan() {
    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient
            .from("iklim_bulanan")
            .select("*")
            .order("periode", { ascending: true })
            .order("kdcpum", { ascending: true });
        if (error) throw new Error(`Gagal memuat iklim_bulanan: ${error.message}`);
        return data || [];
    }

    const rows = await getSeedIklimLokal();
    return [...rows].sort((a, b) =>
        a.periode === b.periode ? a.kdcpum.localeCompare(b.kdcpum) : a.periode.localeCompare(b.periode)
    );
}

export async function upsertIklimRow(row) {
    const payload = {
        kdcpum: row.kdcpum,
        nama_kecamatan: row.nama_kecamatan,
        periode: row.periode,
        suhu_rata2_c: Number(row.suhu_rata2_c),
        curah_hujan_mm: Number(row.curah_hujan_mm ?? 0),
        sumber: (row.sumber || "Input WebGIS").trim(),
        is_simulasi: Boolean(row.is_simulasi)
    };

    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient
            .from("iklim_bulanan")
            .upsert(payload, { onConflict: "kdcpum,periode" })
            .select();
        if (error) throw new Error(`Gagal menyimpan baris iklim: ${error.message}`);
        return data?.[0] || payload;
    }

    const rows = await getSeedIklimLokal();
    const idx = rows.findIndex((r) => r.kdcpum === payload.kdcpum && r.periode === payload.periode);
    if (idx >= 0) {
        rows[idx] = { ...rows[idx], ...payload, updated_at: new Date().toISOString() };
    } else {
        const maxId = rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
        rows.push({ id: maxId + 1, ...payload, created_at: new Date().toISOString() });
    }
    simpanIklimLokal(rows);
    return payload;
}

export async function upsertIklimBatch(rowsInput = []) {
    const sanitized = rowsInput.map((row) => ({
        kdcpum: row.kdcpum,
        nama_kecamatan: row.nama_kecamatan,
        periode: row.periode,
        suhu_rata2_c: Number(row.suhu_rata2_c),
        curah_hujan_mm: Number(row.curah_hujan_mm ?? 0),
        sumber: (row.sumber || "Input WebGIS").trim(),
        is_simulasi: Boolean(row.is_simulasi)
    }));

    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient.rpc("upsert_periode_iklim", {
            p_rows: sanitized
        });
        if (error) throw new Error(`Gagal menyimpan periode iklim: ${error.message}`);
        return data;
    }

    const existing = await getSeedIklimLokal();
    let maxId = existing.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
    const mapByKey = new Map(existing.map((r) => [`${r.kdcpum}|${r.periode}`, r]));

    for (const item of sanitized) {
        const key = `${item.kdcpum}|${item.periode}`;
        const prev = mapByKey.get(key);
        if (prev) {
            mapByKey.set(key, { ...prev, ...item, updated_at: new Date().toISOString() });
        } else {
            maxId += 1;
            mapByKey.set(key, { id: maxId, ...item, created_at: new Date().toISOString() });
        }
    }

    simpanIklimLokal(Array.from(mapByKey.values()));
    return { upserted_count: sanitized.length };
}

export async function deleteIklimRow(id) {
    if (connectionMode === "supabase" && supabaseClient) {
        const { error } = await supabaseClient.from("iklim_bulanan").delete().eq("id", id);
        if (error) throw new Error(`Gagal menghapus data iklim: ${error.message}`);
        return true;
    }

    const rows = await getSeedIklimLokal();
    const filtered = rows.filter((r) => Number(r.id) !== Number(id));
    simpanIklimLokal(filtered);
    return true;
}

export async function deleteIklimPeriode(periode) {
    if (connectionMode === "supabase" && supabaseClient) {
        const { error } = await supabaseClient.from("iklim_bulanan").delete().eq("periode", periode);
        if (error) throw new Error(`Gagal menghapus periode ${periode}: ${error.message}`);
        return true;
    }

    const rows = await getSeedIklimLokal();
    const filtered = rows.filter((r) => r.periode !== periode);
    simpanIklimLokal(filtered);
    return true;
}

async function getSeedTitikRthLokal() {
    if (!cacheRthSeed) {
        const res = await fetch("data/p6_titik_rth.geojson");
        if (!res.ok) throw new Error(`Gagal memuat data/p6_titik_rth.geojson (HTTP ${res.status})`);
        const raw = await res.json();
        cacheRthSeed = {
            type: "FeatureCollection",
            features: (raw.features || []).map((ft, idx) => normalisasiFiturRth(ft, idx))
        };
    }

    const stored = localStorage.getItem(LS_RTH_KEY);
    if (stored) {
        try {
            return JSON.parse(stored);
        } catch {
            // fallback ke seed jika JSON lokal korup
        }
    }

    localStorage.setItem(LS_RTH_KEY, JSON.stringify(cacheRthSeed));
    return cacheRthSeed;
}

function simpanTitikRthLokal(fc) {
    localStorage.setItem(LS_RTH_KEY, JSON.stringify(fc));
}

export async function fetchTitikRthGeoJSON() {
    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient.rpc("get_titik_rth_geojson");
        if (error) throw new Error(`Gagal memuat titik RTH dari Supabase: ${error.message}`);
        const fc = typeof data === "string" ? JSON.parse(data) : data;
        return {
            type: "FeatureCollection",
            features: (fc.features || []).map((ft, idx) => normalisasiFiturRth(ft, idx))
        };
    }

    return await getSeedTitikRthLokal();
}

export async function createTitikRth(payload) {
    const clean = {
        nama_rth: (payload.nama_rth || "RTH Baru").trim(),
        kategori: (payload.kategori || "Taman Kota").trim(),
        luas_m2: payload.luas_m2 !== "" && payload.luas_m2 !== null && payload.luas_m2 !== undefined
            ? Number(payload.luas_m2)
            : null,
        keterangan: (payload.keterangan || "").trim(),
        sumber: (payload.sumber || "Digitasi Mandiri (WebGIS)").trim(),
        is_simulasi: Boolean(payload.is_simulasi),
        lat: Number(payload.lat),
        lon: Number(payload.lon)
    };

    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient
            .from("titik_rth")
            .insert([clean])
            .select();
        if (error) throw new Error(`Gagal menambah titik RTH: ${error.message}`);
        return data?.[0];
    }

    const fc = await getSeedTitikRthLokal();
    const maxId = fc.features.reduce((m, f) => Math.max(m, Number(f.properties?.id) || 0), 0);
    const newFeature = {
        type: "Feature",
        geometry: {
            type: "Point",
            coordinates: [clean.lon, clean.lat]
        },
        properties: {
            id: maxId + 1,
            ...clean,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        }
    };
    fc.features.unshift(newFeature);
    simpanTitikRthLokal(fc);
    return newFeature.properties;
}

export async function updateTitikRth(id, payload) {
    const clean = {
        nama_rth: (payload.nama_rth || "RTH").trim(),
        kategori: (payload.kategori || "Taman Kota").trim(),
        luas_m2: payload.luas_m2 !== "" && payload.luas_m2 !== null && payload.luas_m2 !== undefined
            ? Number(payload.luas_m2)
            : null,
        keterangan: (payload.keterangan || "").trim(),
        sumber: (payload.sumber || "Digitasi Mandiri (WebGIS)").trim(),
        is_simulasi: Boolean(payload.is_simulasi),
        lat: Number(payload.lat),
        lon: Number(payload.lon)
    };

    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient
            .from("titik_rth")
            .update(clean)
            .eq("id", id)
            .select();
        if (error) throw new Error(`Gagal mengubah titik RTH: ${error.message}`);
        return data?.[0];
    }

    const fc = await getSeedTitikRthLokal();
    const idx = fc.features.findIndex((f) => Number(f.properties?.id) === Number(id));
    if (idx === -1) throw new Error(`Titik RTH #${id} tidak ditemukan.`);

    fc.features[idx] = {
        type: "Feature",
        geometry: {
            type: "Point",
            coordinates: [clean.lon, clean.lat]
        },
        properties: {
            ...fc.features[idx].properties,
            ...clean,
            id: Number(id),
            updated_at: new Date().toISOString()
        }
    };
    simpanTitikRthLokal(fc);
    return fc.features[idx].properties;
}

export async function deleteTitikRth(id) {
    if (connectionMode === "supabase" && supabaseClient) {
        const { error } = await supabaseClient.from("titik_rth").delete().eq("id", id);
        if (error) throw new Error(`Gagal menghapus titik RTH: ${error.message}`);
        return true;
    }

    const fc = await getSeedTitikRthLokal();
    fc.features = fc.features.filter((f) => Number(f.properties?.id) !== Number(id));
    simpanTitikRthLokal(fc);
    return true;
}

export async function runPointInPolygon() {
    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient.rpc("hitung_rth_per_kecamatan");
        if (error) throw new Error(`Gagal analisis Point-in-Polygon PostGIS: ${error.message}`);
        return {
            engine: "PostGIS ST_Contains",
            rows: data || []
        };
    }

    const [kecFC, rthFC] = await Promise.all([fetchKecamatanGeoJSON(), fetchTitikRthGeoJSON()]);
    const turfLib = window.turf;
    if (!turfLib) throw new Error("Turf.js tidak tersedia untuk analisis spasial lokal.");

    const counts = new Map();
    kecFC.features.forEach((k) => counts.set(k.properties.kdcpum, 0));

    for (const pt of rthFC.features) {
        for (const k of kecFC.features) {
            if (turfLib.booleanPointInPolygon(pt, k)) {
                const kd = k.properties.kdcpum;
                counts.set(kd, (counts.get(kd) || 0) + 1);
                break;
            }
        }
    }

    const rows = kecFC.features
        .map((k) => {
            const p = k.properties;
            const jml = counts.get(p.kdcpum) || 0;
            const luas = Number(p.luas_km2) || 0;
            const pend = Number(p.jumlah_penduduk) || 0;
            return {
                kdcpum: p.kdcpum,
                nama_kecamatan: p.nama_kecamatan,
                tipologi: p.tipologi,
                luas_km2: luas,
                jumlah_penduduk: pend,
                kepadatan_km2: Number(p.kepadatan_km2) || 0,
                skor_rth: Number(p.skor_rth) || 0,
                jumlah_rth: jml,
                rth_per_km2: luas > 0 ? Number((jml / luas).toFixed(2)) : 0,
                rth_per_10rb_jiwa: pend > 0 ? Number(((jml * 10000) / pend).toFixed(2)) : 0,
                rekomendasi_dss: hitungRekomendasiDSS(p.skor_rth)
            };
        })
        .sort((a, b) => b.skor_rth - a.skor_rth);

    return {
        engine: "Turf.js booleanPointInPolygon (Lokal)",
        rows
    };
}

export async function runBufferAnalysis(lon, lat, radiusM) {
    if (connectionMode === "supabase" && supabaseClient) {
        const { data, error } = await supabaseClient.rpc("analisis_buffer_rth", {
            p_lon: Number(lon),
            p_lat: Number(lat),
            p_radius_m: Number(radiusM)
        });
        if (error) throw new Error(`Gagal analisis Buffer PostGIS: ${error.message}`);
        return {
            engine: "PostGIS ST_Buffer & ST_DWithin",
            ...data
        };
    }

    const [kecFC, rthFC] = await Promise.all([fetchKecamatanGeoJSON(), fetchTitikRthGeoJSON()]);
    const turfLib = window.turf;
    if (!turfLib) throw new Error("Turf.js tidak tersedia untuk analisis buffer lokal.");

    const centerPt = turfLib.point([Number(lon), Number(lat)]);
    const bufFeat = turfLib.buffer(centerPt, Number(radiusM) / 1000, { units: "kilometers", steps: 48 });
    bufFeat.properties = { lon: Number(lon), lat: Number(lat), radius_m: Number(radiusM) };

    const luasBufKm2 = Number((turfLib.area(bufFeat) / 1e6).toFixed(4));

    const titikDalamRadius = [];
    for (const pt of rthFC.features) {
        const distM = turfLib.distance(centerPt, pt, { units: "meters" });
        if (distM <= Number(radiusM)) {
            titikDalamRadius.push({
                ...pt.properties,
                jarak_m: Number(distM.toFixed(1))
            });
        }
    }
    titikDalamRadius.sort((a, b) => a.jarak_m - b.jarak_m);

    const kecamatanTerlayani = [];
    for (const k of kecFC.features) {
        if (!turfLib.booleanIntersects(k, bufFeat)) continue;
        let interAreaM2 = 0;
        try {
            const inter = turfLib.intersect(turfLib.featureCollection([k, bufFeat]));
            if (inter) {
                interAreaM2 = turfLib.area(inter);
            }
        } catch {
            interAreaM2 = 0;
        }
        if (interAreaM2 > 0) {
            const kecAreaM2 = turfLib.area(k);
            kecamatanTerlayani.push({
                kdcpum: k.properties.kdcpum,
                nama_kecamatan: k.properties.nama_kecamatan,
                skor_rth: k.properties.skor_rth,
                luas_irisan_km2: Number((interAreaM2 / 1e6).toFixed(4)),
                persen_terlayani: Math.min(100, Number(((interAreaM2 / kecAreaM2) * 100).toFixed(2)))
            });
        }
    }
    kecamatanTerlayani.sort((a, b) => b.luas_irisan_km2 - a.luas_irisan_km2);

    return {
        engine: "Turf.js Buffer & Intersect (Lokal)",
        buffer_geojson: bufFeat,
        luas_buffer_km2: luasBufKm2,
        jumlah_rth_dalam_radius: titikDalamRadius.length,
        titik_dalam_radius: titikDalamRadius,
        kecamatan_terlayani: kecamatanTerlayani
    };
}

export function resetLocalData() {
    localStorage.removeItem(LS_IKLIM_KEY);
    localStorage.removeItem(LS_RTH_KEY);
}