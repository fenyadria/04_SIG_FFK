// Konfigurasi koneksi Supabase (PostgreSQL + PostGIS) dan metadata layer P1-P6
// Jika URL/key kosong, WebGIS otomatis memakai mode Preview Lokal (fallback + Turf.js).

export const SUPABASE_URL = "https://tigvyexdwgrfnevhxsax.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_TLzugTzcVpVmWN5IROB55Q_BLhlX4lZ";

export function isSupabaseConfigured() {
    const url = (SUPABASE_URL || "").trim();
    const key = (SUPABASE_ANON_KEY || "").trim();
    return (
        url.startsWith("https://") &&
        !url.includes("YOUR_") &&
        key.length > 20 &&
        !key.includes("YOUR_")
    );
}

export const P3_METRICS = {
    ndvi_mean: {
        key: "ndvi_mean",
        label: "Indeks Vegetasi (NDVI)",
        shortLabel: "NDVI",
        unit: "Indeks (-1 s.d. 1)",
        decimals: 4,
        classification: "Natural Breaks (Jenks, 5 kelas)",
        source: "Citra Landsat 8/9 OLI/TIRS Level-2 (USGS)",
        year: "2026"
    },
    ndbi_mean: {
        key: "ndbi_mean",
        label: "Indeks Lahan Terbangun (NDBI)",
        shortLabel: "NDBI",
        unit: "Indeks (-1 s.d. 1)",
        decimals: 4,
        classification: "Natural Breaks (Jenks, 5 kelas)",
        source: "Citra Landsat 8/9 OLI/TIRS Level-2 (USGS)",
        year: "2026"
    },
    kepadatan_km2: {
        key: "kepadatan_km2",
        label: "Kepadatan Penduduk",
        shortLabel: "Kepadatan",
        unit: "jiwa/km\u00B2",
        decimals: 0,
        classification: "Natural Breaks (Jenks, 5 kelas)",
        source: "BPS Kota Bandar Lampung Dalam Angka",
        year: "2025/2026"
    },
    lst_mean: {
        key: "lst_mean",
        label: "Suhu Permukaan Lahan (LST)",
        shortLabel: "LST",
        unit: "\u00B0C",
        decimals: 2,
        classification: "Natural Breaks (Jenks, 5 kelas)",
        source: "Citra Landsat 8/9 TIRS Level-2 (USGS)",
        year: "2026"
    }
};

export const P5_INDICATORS = {
    suhu_rata2_c: {
        key: "suhu_rata2_c",
        label: "Suhu Permukaan Tanah (LST) Bulanan",
        shortLabel: "Suhu (\u00B0C)",
        unit: "\u00B0C",
        decimals: 2,
        classification: "Equal Interval (5 kelas)",
        source: "ERA5-Land (Open-Meteo) + Downscaling UHI Landsat 9 (30m)",
        year: "2026"
    },
    curah_hujan_mm: {
        key: "curah_hujan_mm",
        label: "Total Curah Hujan Bulanan",
        shortLabel: "Curah Hujan (mm)",
        unit: "mm/bulan",
        decimals: 1,
        classification: "Equal Interval (5 kelas)",
        source: "ERA5-Land (Open-Meteo Archive)",
        year: "2026"
    }
};

export const LAYER_METADATA = {
    p1_batas: {
        code: "P1",
        title: "Batas Administrasi 20 Kecamatan",
        source: "BIG Ina-Geoportal (TASWIL 2026)",
        sourceUrl: "https://tanahair.indonesia.go.id/",
        year: "2026",
        unit: "Wilayah Administrasi (km\u00B2)",
        classification: "Simbol Tunggal (Batas Garis)",
        geometryType: "MultiPolygon",
        measurementLevel: "Nominal"
    },
    p2_tutupan: {
        code: "P1/P2",
        title: "Tutupan Lahan Kota Bandar Lampung",
        source: "Esri Sentinel-2 10m Land Cover (Living Atlas)",
        sourceUrl: "https://livingatlas.arcgis.com/en/home/",
        year: "2025",
        unit: "Kelas Tutupan Lahan (ha)",
        classification: "Unique Values - Korokromatik (8 kelas)",
        geometryType: "MultiPolygon",
        measurementLevel: "Nominal"
    },
    p2_tipologi: {
        code: "P2",
        title: "Tipologi Kewilayahan 20 Kecamatan",
        source: "BIG Ina-Geoportal + Klasifikasi Kewilayahan",
        sourceUrl: "https://tanahair.indonesia.go.id/",
        year: "2026",
        unit: "Kategori Tipologi (T1\u2013T6)",
        classification: "Unique Values - Korokromatik (6 kelas)",
        geometryType: "MultiPolygon",
        measurementLevel: "Nominal"
    },
    p3_kuantitatif: {
        code: "P3",
        title: "Tematik Kuantitatif (NDVI, NDBI, Kepadatan, LST)",
        source: "Landsat 8/9 C2L2 (USGS) & BPS Kota Bandar Lampung",
        sourceUrl: "https://earthexplorer.usgs.gov/",
        year: "2025\u20132026",
        unit: "Indeks / jiwa/km\u00B2 / \u00B0C",
        classification: "Natural Breaks (Jenks, 5 kelas)",
        geometryType: "MultiPolygon",
        measurementLevel: "Rasio / Interval"
    },
    p4_prioritas: {
        code: "P4",
        title: "Hasil Analisis Prioritas Pengembangan RTH",
        source: "Weighted Overlay (LST, NDBI, Kepadatan, NDVI) + PostGIS",
        sourceUrl: "https://earthexplorer.usgs.gov/",
        year: "2026",
        unit: "Skor Prioritas (0\u20131) & Peringkat",
        classification: "Natural Breaks (Jenks, 5 kelas)",
        geometryType: "MultiPolygon",
        measurementLevel: "Ordinal / Skor Indeks"
    },
    p5_iklim: {
        code: "P5",
        title: "Suhu Permukaan & Curah Hujan Bulanan (ERA5-Land + UHI 30m)",
        source: "Open-Meteo ERA5-Land + Downscaling UHI Landsat 9 (USGS)",
        sourceUrl: "https://open-meteo.com/en/docs/historical-weather-api",
        year: "2026-01 s.d. 2026-10+",
        unit: "\u00B0C / mm/bulan",
        classification: "Equal Interval (5 kelas)",
        geometryType: "MultiPolygon",
        measurementLevel: "Interval / Rasio"
    },
    p6_titik_rth: {
        code: "P6",
        title: "30 Titik RTH Eksisting & Digitasi WebGIS",
        source: "Digitasi Mandiri (Citra Satelit & Verifikasi Lokasi)",
        sourceUrl: "https://www.openstreetmap.org/",
        year: "2026",
        unit: "Lokasi Titik RTH",
        classification: "Kategori Sumber/Jenis (Titik)",
        geometryType: "Point",
        measurementLevel: "Nominal"
    },
    p6_jalan: {
        code: "P6",
        title: "Jaringan Jalan Pendukung",
        source: "OpenStreetMap (Geofabrik / Overpass)",
        sourceUrl: "https://www.openstreetmap.org/",
        year: "2026",
        unit: "Hierarki Jalan & Panjang (m)",
        classification: "Kategori Hierarki Jalan (6 kelas)",
        geometryType: "MultiLineString",
        measurementLevel: "Ordinal / Nominal"
    }
};

export const DATA_SOURCES_TABLE = [
    {
        slot: "Data Terbuka",
        nama: "Tutupan Lahan Esri Sentinel-2 10m",
        instansi: "Esri / ArcGIS Living Atlas",
        url: "https://livingatlas.arcgis.com/en/home/",
        tahun: "2025",
        format: "GeoTIFF -> GeoJSON",
        resolusi: "10 m"
    },
    {
        slot: "Data Terbuka",
        nama: "Jumlah & Kepadatan Penduduk Kota Bandar Lampung",
        instansi: "BPS Kota Bandar Lampung",
        url: "https://bandarlampungkota.bps.go.id/id/publication/2026/02/27/d966af318b2cc53d3da15173/bandar-lampung-municipality-in-figures-2026.html",
        tahun: "2025/2026",
        format: "Tabel -> Atribut Kecamatan",
        resolusi: "20 Kecamatan"
    },
    {
        slot: "Data Terbuka",
        nama: "Citra Landsat 8/9 OLI/TIRS C2L2 (NDVI, NDBI, LST)",
        instansi: "USGS EarthExplorer",
        url: "https://earthexplorer.usgs.gov/",
        tahun: "2026",
        format: "GeoTIFF -> Zonal Statistics",
        resolusi: "30 m"
    },
    {
        slot: "Data Terbuka",
        nama: "Batas Administrasi 20 Kecamatan & Jaringan Jalan",
        instansi: "BIG Ina-Geoportal & OpenStreetMap",
        url: "https://tanahair.indonesia.go.id/",
        tahun: "2026",
        format: "GPKG / PostGIS",
        resolusi: "1:10.000\u20131:25.000"
    },
    {
        slot: "Data Digitasi",
        nama: "30 Titik RTH Eksisting & Digitasi Taman/RTH Baru",
        instansi: "Digitasi Mandiri (Citra Satelit & Verifikasi Lokasi)",
        url: "https://www.openstreetmap.org/",
        tahun: "2026",
        format: "PostGIS Point (CRUD)",
        resolusi: "30+ Titik Lokasi"
    },
    {
        slot: "Data Dinamis",
        nama: "Runtun Waktu Suhu Permukaan (LST) & Curah Hujan Bulanan",
        instansi: "Open-Meteo ERA5-Land + Downscaling UHI Landsat 9 (30m)",
        url: "https://open-meteo.com/en/docs/historical-weather-api",
        tahun: "2026-01 s.d. 2026-10+",
        format: "PostGIS / Time-Series",
        resolusi: "Bulanan per Kecamatan"
    }
];