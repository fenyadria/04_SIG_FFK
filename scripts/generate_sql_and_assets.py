import csv
import json
import os
from collections import defaultdict


def sql_str(val):
    if val is None:
        return "NULL"
    s = str(val).replace("'", "''")
    return f"'{s}'"


def round_coords(coords, decimals=5):
    if isinstance(coords, (int, float)):
        return round(coords, decimals)
    if isinstance(coords, list) and len(coords) >= 2 and isinstance(coords[0], (int, float)):
        return [round(coords[0], decimals), round(coords[1], decimals)]
    return [round_coords(c, decimals) for c in coords]


def build_schema_sql():
    return """-- Skema Database PostgreSQL + PostGIS, RLS, dan Fungsi RPC Spasial
-- WebGIS Prioritas RTH & Iklim Mikro Kota Bandar Lampung

CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Tabel Master Kecamatan (20 Kecamatan Kota Bandar Lampung)
CREATE TABLE IF NOT EXISTS public.kecamatan (
    id BIGSERIAL PRIMARY KEY,
    kdcpum TEXT UNIQUE NOT NULL,
    nama_kecamatan TEXT NOT NULL,
    kota TEXT NOT NULL DEFAULT 'Kota Bandar Lampung',
    provinsi TEXT NOT NULL DEFAULT 'Lampung',
    luas_km2 DOUBLE PRECISION NOT NULL,
    tipologi TEXT NOT NULL,
    ndvi_mean DOUBLE PRECISION NOT NULL,
    ndbi_mean DOUBLE PRECISION NOT NULL,
    jumlah_penduduk INTEGER NOT NULL,
    kepadatan_km2 DOUBLE PRECISION NOT NULL,
    lst_mean DOUBLE PRECISION NOT NULL,
    lst_min DOUBLE PRECISION NOT NULL,
    lst_max DOUBLE PRECISION NOT NULL,
    norm_lst DOUBLE PRECISION NOT NULL,
    norm_ndbi DOUBLE PRECISION NOT NULL,
    norm_padat DOUBLE PRECISION NOT NULL,
    norm_ndvi DOUBLE PRECISION NOT NULL,
    skor_rth DOUBLE PRECISION NOT NULL,
    geom geometry(MultiPolygon, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_kecamatan_geom
    ON public.kecamatan USING GIST (geom);

-- 2. Tabel Dinamis Runtun Waktu Iklim Bulanan (P5)
CREATE TABLE IF NOT EXISTS public.iklim_bulanan (
    id BIGSERIAL PRIMARY KEY,
    kdcpum TEXT NOT NULL REFERENCES public.kecamatan(kdcpum) ON DELETE CASCADE,
    nama_kecamatan TEXT NOT NULL,
    periode TEXT NOT NULL CHECK (periode ~ '^\\d{4}-\\d{2}$'),
    suhu_rata2_c DOUBLE PRECISION NOT NULL,
    curah_hujan_mm DOUBLE PRECISION NOT NULL DEFAULT 0,
    sumber TEXT NOT NULL DEFAULT 'Input WebGIS',
    is_simulasi BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (kdcpum, periode)
);

CREATE INDEX IF NOT EXISTS idx_iklim_bulanan_periode
    ON public.iklim_bulanan (periode);

CREATE OR REPLACE FUNCTION public.fn_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_iklim_updated_at ON public.iklim_bulanan;
CREATE TRIGGER trg_iklim_updated_at
    BEFORE UPDATE ON public.iklim_bulanan
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_touch_updated_at();

-- 3. Tabel Titik RTH Eksisting & Digitasi Baru (P6 + CRUD Web)
CREATE TABLE IF NOT EXISTS public.titik_rth (
    id BIGSERIAL PRIMARY KEY,
    nama_rth TEXT NOT NULL,
    kategori TEXT NOT NULL DEFAULT 'Taman Kota',
    luas_m2 DOUBLE PRECISION,
    keterangan TEXT,
    sumber TEXT NOT NULL DEFAULT 'Digitasi Mandiri (WebGIS)',
    is_simulasi BOOLEAN NOT NULL DEFAULT FALSE,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    geom geometry(Point, 4326) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_titik_rth_geom
    ON public.titik_rth USING GIST (geom);

CREATE OR REPLACE FUNCTION public.fn_sync_titik_rth_geom()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.geom := ST_SetSRID(ST_MakePoint(NEW.lon, NEW.lat), 4326);
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_titik_rth_sync_geom ON public.titik_rth;
CREATE TRIGGER trg_titik_rth_sync_geom
    BEFORE INSERT OR UPDATE ON public.titik_rth
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_sync_titik_rth_geom();

-- Row Level Security (RLS) dan Hak Akses Publik

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.kecamatan TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.iklim_bulanan TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.titik_rth TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

ALTER TABLE public.kecamatan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iklim_bulanan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.titik_rth ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read kecamatan" ON public.kecamatan;
CREATE POLICY "Public read kecamatan"
    ON public.kecamatan FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public read iklim_bulanan" ON public.iklim_bulanan;
CREATE POLICY "Public read iklim_bulanan"
    ON public.iklim_bulanan FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public insert iklim_bulanan" ON public.iklim_bulanan;
CREATE POLICY "Public insert iklim_bulanan"
    ON public.iklim_bulanan FOR INSERT TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Public update iklim_bulanan" ON public.iklim_bulanan;
CREATE POLICY "Public update iklim_bulanan"
    ON public.iklim_bulanan FOR UPDATE TO anon, authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete iklim_bulanan" ON public.iklim_bulanan;
CREATE POLICY "Public delete iklim_bulanan"
    ON public.iklim_bulanan FOR DELETE TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public read titik_rth" ON public.titik_rth;
CREATE POLICY "Public read titik_rth"
    ON public.titik_rth FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public insert titik_rth" ON public.titik_rth;
CREATE POLICY "Public insert titik_rth"
    ON public.titik_rth FOR INSERT TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Public update titik_rth" ON public.titik_rth;
CREATE POLICY "Public update titik_rth"
    ON public.titik_rth FOR UPDATE TO anon, authenticated
    USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public delete titik_rth" ON public.titik_rth;
CREATE POLICY "Public delete titik_rth"
    ON public.titik_rth FOR DELETE TO anon, authenticated
    USING (true);

-- Fungsi RPC Spasial & CRUD Batch (PostGIS)

-- A. Ambil GeoJSON seluruh 20 kecamatan
CREATE OR REPLACE FUNCTION public.get_kecamatan_geojson()
RETURNS JSONB
LANGUAGE sql
STABLE
AS $$
    SELECT jsonb_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', ST_AsGeoJSON(k.geom)::jsonb,
                    'properties', jsonb_build_object(
                        'id', k.id,
                        'kdcpum', k.kdcpum,
                        'KDCPUM', k.kdcpum,
                        'NAMOBJ', k.nama_kecamatan,
                        'nama_kecamatan', k.nama_kecamatan,
                        'WADMKK', k.kota,
                        'WADMPR', k.provinsi,
                        'LUASWH', k.luas_km2,
                        'luas_km2', k.luas_km2,
                        'Tipologi', k.tipologi,
                        'tipologi', k.tipologi,
                        'ndvi_mean', k.ndvi_mean,
                        'ndbi_mean', k.ndbi_mean,
                        'jumlah_penduduk', k.jumlah_penduduk,
                        'kepadatan_km2', k.kepadatan_km2,
                        'lst_mean', k.lst_mean,
                        'lst_min', k.lst_min,
                        'lst_max', k.lst_max,
                        'norm_lst', k.norm_lst,
                        'norm_ndbi', k.norm_ndbi,
                        'norm_padat', k.norm_padat,
                        'norm_ndvi', k.norm_ndvi,
                        'skor_rth', k.skor_rth
                    )
                )
                ORDER BY k.kdcpum
            ),
            '[]'::jsonb
        )
    )
    FROM public.kecamatan k;
$$;

-- B. Ambil GeoJSON seluruh titik RTH
CREATE OR REPLACE FUNCTION public.get_titik_rth_geojson()
RETURNS JSONB
LANGUAGE sql
STABLE
AS $$
    SELECT jsonb_build_object(
        'type', 'FeatureCollection',
        'features', COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'type', 'Feature',
                    'geometry', ST_AsGeoJSON(r.geom)::jsonb,
                    'properties', jsonb_build_object(
                        'id', r.id,
                        'nama_rth', r.nama_rth,
                        'kategori', r.kategori,
                        'luas_m2', r.luas_m2,
                        'keterangan', r.keterangan,
                        'sumber', r.sumber,
                        'is_simulasi', r.is_simulasi,
                        'lat', r.lat,
                        'lon', r.lon,
                        'created_at', r.created_at,
                        'updated_at', r.updated_at
                    )
                )
                ORDER BY r.id DESC
            ),
            '[]'::jsonb
        )
    )
    FROM public.titik_rth r;
$$;

-- C. Analisis Spasial Point-in-Polygon: Hitung Titik RTH per Kecamatan
CREATE OR REPLACE FUNCTION public.hitung_rth_per_kecamatan()
RETURNS TABLE (
    kdcpum TEXT,
    nama_kecamatan TEXT,
    tipologi TEXT,
    luas_km2 DOUBLE PRECISION,
    jumlah_penduduk INTEGER,
    kepadatan_km2 DOUBLE PRECISION,
    skor_rth DOUBLE PRECISION,
    jumlah_rth BIGINT,
    rth_per_km2 DOUBLE PRECISION,
    rth_per_10rb_jiwa DOUBLE PRECISION,
    rekomendasi_dss TEXT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        k.kdcpum,
        k.nama_kecamatan,
        k.tipologi,
        k.luas_km2,
        k.jumlah_penduduk,
        k.kepadatan_km2,
        k.skor_rth,
        COUNT(r.id)::BIGINT AS jumlah_rth,
        ROUND((COUNT(r.id)::NUMERIC / NULLIF(k.luas_km2::NUMERIC, 0)), 2)::DOUBLE PRECISION AS rth_per_km2,
        ROUND(((COUNT(r.id)::NUMERIC * 10000.0) / NULLIF(k.jumlah_penduduk::NUMERIC, 0)), 2)::DOUBLE PRECISION AS rth_per_10rb_jiwa,
        CASE
            WHEN k.skor_rth >= 0.80 THEN 'Prioritas Utama - Intervensi RTH Mendesak'
            WHEN k.skor_rth >= 0.60 THEN 'Prioritas Tinggi - Tambah Taman & Jalur Hijau'
            WHEN k.skor_rth >= 0.40 THEN 'Prioritas Sedang - Optimalisasi RTH Eksisting'
            ELSE 'Prioritas Rendah - Pertahankan Vegetasi Eksisting'
        END AS rekomendasi_dss
    FROM public.kecamatan k
    LEFT JOIN public.titik_rth r
        ON ST_Contains(k.geom, r.geom)
    GROUP BY
        k.id, k.kdcpum, k.nama_kecamatan, k.tipologi, k.luas_km2,
        k.jumlah_penduduk, k.kepadatan_km2, k.skor_rth
    ORDER BY k.skor_rth DESC;
$$;

-- D. Analisis Spasial Buffer / Radius Layanan RTH
CREATE OR REPLACE FUNCTION public.analisis_buffer_rth(
    p_lon DOUBLE PRECISION,
    p_lat DOUBLE PRECISION,
    p_radius_m DOUBLE PRECISION
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_pt_geog geography;
    v_buf_geom geometry;
    v_luas_buf_km2 DOUBLE PRECISION;
    v_titik JSONB;
    v_kecamatan JSONB;
BEGIN
    v_pt_geog := ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography;
    v_buf_geom := ST_Buffer(v_pt_geog, p_radius_m)::geometry;
    v_luas_buf_km2 := ROUND((ST_Area(v_buf_geom::geography) / 1000000.0)::numeric, 4)::DOUBLE PRECISION;

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', r.id,
                'nama_rth', r.nama_rth,
                'kategori', r.kategori,
                'sumber', r.sumber,
                'is_simulasi', r.is_simulasi,
                'lat', r.lat,
                'lon', r.lon,
                'jarak_m', ROUND(ST_Distance(r.geom::geography, v_pt_geog)::numeric, 1)::DOUBLE PRECISION
            )
            ORDER BY ST_Distance(r.geom::geography, v_pt_geog) ASC
        ),
        '[]'::jsonb
    )
    INTO v_titik
    FROM public.titik_rth r
    WHERE ST_DWithin(r.geom::geography, v_pt_geog, p_radius_m);

    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'kdcpum', sub.kdcpum,
                'nama_kecamatan', sub.nama_kecamatan,
                'skor_rth', sub.skor_rth,
                'luas_irisan_km2', sub.luas_irisan_km2,
                'persen_terlayani', sub.persen_terlayani
            )
            ORDER BY sub.luas_irisan_km2 DESC
        ),
        '[]'::jsonb
    )
    INTO v_kecamatan
    FROM (
        SELECT
            k.kdcpum,
            k.nama_kecamatan,
            k.skor_rth,
            ROUND((ST_Area(ST_Intersection(k.geom, v_buf_geom)::geography) / 1000000.0)::numeric, 4)::DOUBLE PRECISION AS luas_irisan_km2,
            LEAST(
                100.0,
                ROUND(
                    ((ST_Area(ST_Intersection(k.geom, v_buf_geom)::geography) / NULLIF(ST_Area(k.geom::geography), 0)) * 100.0)::numeric,
                    2
                )
            )::DOUBLE PRECISION AS persen_terlayani
        FROM public.kecamatan k
        WHERE ST_Intersects(k.geom, v_buf_geom)
    ) sub;

    RETURN jsonb_build_object(
        'buffer_geojson', jsonb_build_object(
            'type', 'Feature',
            'geometry', ST_AsGeoJSON(v_buf_geom)::jsonb,
            'properties', jsonb_build_object(
                'lon', p_lon,
                'lat', p_lat,
                'radius_m', p_radius_m
            )
        ),
        'luas_buffer_km2', v_luas_buf_km2,
        'jumlah_rth_dalam_radius', jsonb_array_length(v_titik),
        'titik_dalam_radius', v_titik,
        'kecamatan_terlayani', v_kecamatan
    );
END;
$$;

-- E. Upsert Batch 1 Periode Iklim (Input Batch & Import CSV)
CREATE OR REPLACE FUNCTION public.upsert_periode_iklim(p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
    v_count INTEGER := 0;
BEGIN
    WITH upserted AS (
        INSERT INTO public.iklim_bulanan (
            kdcpum,
            nama_kecamatan,
            periode,
            suhu_rata2_c,
            curah_hujan_mm,
            sumber,
            is_simulasi
        )
        SELECT
            r.kdcpum,
            r.nama_kecamatan,
            r.periode,
            r.suhu_rata2_c,
            COALESCE(r.curah_hujan_mm, 0),
            COALESCE(NULLIF(r.sumber, ''), 'Input WebGIS'),
            COALESCE(r.is_simulasi, FALSE)
        FROM jsonb_to_recordset(p_rows) AS r(
            kdcpum TEXT,
            nama_kecamatan TEXT,
            periode TEXT,
            suhu_rata2_c DOUBLE PRECISION,
            curah_hujan_mm DOUBLE PRECISION,
            sumber TEXT,
            is_simulasi BOOLEAN
        )
        ON CONFLICT (kdcpum, periode) DO UPDATE SET
            nama_kecamatan = EXCLUDED.nama_kecamatan,
            suhu_rata2_c = EXCLUDED.suhu_rata2_c,
            curah_hujan_mm = EXCLUDED.curah_hujan_mm,
            sumber = EXCLUDED.sumber,
            is_simulasi = EXCLUDED.is_simulasi,
            updated_at = NOW()
        RETURNING 1
    )
    SELECT COUNT(*) INTO v_count FROM upserted;

    RETURN jsonb_build_object('upserted_count', v_count);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_kecamatan_geojson() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_titik_rth_geojson() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hitung_rth_per_kecamatan() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analisis_buffer_rth(DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_periode_iklim(JSONB) TO anon, authenticated;
"""


def write_seed_kecamatan(kec_geojson):
    kec_lines = [
        "-- Seed 20 Kecamatan Kota Bandar Lampung (EPSG:4326, 2D)",
        "",
    ]
    for ft in kec_geojson["features"]:
        p = ft["properties"]
        geom_rounded = {
            "type": ft["geometry"]["type"],
            "coordinates": round_coords(ft["geometry"]["coordinates"], 5),
        }
        geom_json_str = json.dumps(geom_rounded, separators=(",", ":"))
        geom_expr = (
            f"ST_Multi(ST_CollectionExtract(ST_MakeValid("
            f"ST_SetSRID(ST_Force2D(ST_GeomFromGeoJSON({sql_str(geom_json_str)})), 4326)"
            f"), 3))"
        )
        stmt = (
            "INSERT INTO public.kecamatan (\n"
            "    kdcpum, nama_kecamatan, kota, provinsi, luas_km2, tipologi,\n"
            "    ndvi_mean, ndbi_mean, jumlah_penduduk, kepadatan_km2,\n"
            "    lst_mean, lst_min, lst_max, norm_lst, norm_ndbi, norm_padat, norm_ndvi, skor_rth, geom\n"
            ") VALUES (\n"
            f"    {sql_str(p['KDCPUM'])}, {sql_str(p.get('NAMOBJ') or p.get('WADMKC'))}, "
            f"{sql_str(p.get('WADMKK') or 'Kota Bandar Lampung')}, {sql_str(p.get('WADMPR') or 'Lampung')}, "
            f"{round(float(p['LUASWH']), 6)}, {sql_str(p['Tipologi'])},\n"
            f"    {round(float(p['ndvi_mean']), 6)}, {round(float(p['ndbi_mean']), 6)}, "
            f"{int(round(float(p['jumlah_penduduk'])))}, {round(float(p['kepadatan_km2']), 2)},\n"
            f"    {round(float(p['lst_mean']), 4)}, {round(float(p['lst_min']), 4)}, {round(float(p['lst_max']), 4)}, "
            f"{round(float(p['norm_lst']), 6)}, {round(float(p['norm_ndbi']), 6)}, "
            f"{round(float(p['norm_padat']), 6)}, {round(float(p['norm_ndvi']), 6)}, "
            f"{round(float(p['skor_rth']), 6)},\n"
            f"    {geom_expr}\n"
            ")\n"
            "ON CONFLICT (kdcpum) DO UPDATE SET\n"
            "    nama_kecamatan = EXCLUDED.nama_kecamatan,\n"
            "    kota = EXCLUDED.kota,\n"
            "    provinsi = EXCLUDED.provinsi,\n"
            "    luas_km2 = EXCLUDED.luas_km2,\n"
            "    tipologi = EXCLUDED.tipologi,\n"
            "    ndvi_mean = EXCLUDED.ndvi_mean,\n"
            "    ndbi_mean = EXCLUDED.ndbi_mean,\n"
            "    jumlah_penduduk = EXCLUDED.jumlah_penduduk,\n"
            "    kepadatan_km2 = EXCLUDED.kepadatan_km2,\n"
            "    lst_mean = EXCLUDED.lst_mean,\n"
            "    lst_min = EXCLUDED.lst_min,\n"
            "    lst_max = EXCLUDED.lst_max,\n"
            "    norm_lst = EXCLUDED.norm_lst,\n"
            "    norm_ndbi = EXCLUDED.norm_ndbi,\n"
            "    norm_padat = EXCLUDED.norm_padat,\n"
            "    norm_ndvi = EXCLUDED.norm_ndvi,\n"
            "    skor_rth = EXCLUDED.skor_rth,\n"
            "    geom = EXCLUDED.geom;\n"
        )
        kec_lines.append(stmt)

    with open("sql/02_seed_kecamatan.sql", "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(kec_lines))


def main():
    os.makedirs("sql", exist_ok=True)

    with open("data/p2_p4_prioritas_rth.geojson", "r", encoding="utf-8") as f:
        kec_geojson = json.load(f)

    with open("data/p6_titik_rth.geojson", "r", encoding="utf-8") as f:
        rth_geojson = json.load(f)

    with open("data/p6_jalan_pendukung.geojson", "r", encoding="utf-8") as f:
        jalan_geojson = json.load(f)

    with open("scripts/centroids.json", "r", encoding="utf-8") as f:
        centroids = json.load(f)

    with open("scripts/era5_raw.json", "r", encoding="utf-8") as f:
        era5_raw = json.load(f)

    # 1. Write 01_schema_and_rpc.sql
    with open("sql/01_schema_and_rpc.sql", "w", encoding="utf-8", newline="\n") as f:
        f.write(build_schema_sql())

    # 2. Write 02_seed_kecamatan.sql (20 rows, rounded to 5 decimals, strictly 2D)
    write_seed_kecamatan(kec_geojson)

    # 3. Aggregate ERA5-Land monthly data (2026-01..2026-10 for seed, 2026-11 for sample CSV)
    seed_months = [f"2026-{m:02d}" for m in range(1, 11)]
    seed_rows = []
    demo_rows = []

    for c, rec in zip(centroids, era5_raw):
        daily = rec["daily"]
        by_month = defaultdict(lambda: {"temps": [], "rains": []})
        for dt, t, r in zip(
            daily["time"],
            daily["temperature_2m_mean"],
            daily["precipitation_sum"],
        ):
            ym = dt[:7]
            if t is not None:
                by_month[ym]["temps"].append(float(t))
            if r is not None:
                by_month[ym]["rains"].append(float(r))

        for ym in seed_months:
            temps = by_month[ym]["temps"]
            rains = by_month[ym]["rains"]
            suhu = round(sum(temps) / len(temps), 2)
            hujan = round(sum(rains), 1)
            seed_rows.append(
                {
                    "kdcpum": c["kdcpum"],
                    "nama_kecamatan": c["nama_kecamatan"],
                    "periode": ym,
                    "suhu_rata2_c": suhu,
                    "curah_hujan_mm": hujan,
                    "sumber": "ERA5-Land (Open-Meteo Archive)",
                    "is_simulasi": False,
                }
            )

        nov_temps = by_month["2026-11"]["temps"]
        nov_rains = by_month["2026-11"]["rains"]
        nov_complete = len(nov_temps) == 30 and len(nov_rains) == 30
        demo_rows.append(
            {
                "kdcpum": c["kdcpum"],
                "nama_kecamatan": c["nama_kecamatan"],
                "periode": "2026-11",
                "suhu_rata2_c": round(sum(nov_temps) / len(nov_temps), 2) if nov_temps else 27.5,
                "curah_hujan_mm": round(sum(nov_rains), 1) if nov_rains else 180.0,
                "sumber": "ERA5-Land (Open-Meteo Archive)" if nov_complete else "Simulasi Proyeksi WebGIS",
                "is_simulasi": "false" if nov_complete else "true",
            }
        )

    # Sort seed_rows by periode then kdcpum
    seed_rows.sort(key=lambda r: (r["periode"], r["kdcpum"]))
    demo_rows.sort(key=lambda r: r["kdcpum"])

    # Write sql/03_seed_iklim_bulanan.sql
    iklim_lines = [
        "-- Seed 200 Baris Iklim Bulanan ERA5-Land (2026-01 s.d. 2026-10 x 20 Kec)",
        "-- Sumber: Open-Meteo Historical Weather API (ERA5-Land)",
        "",
        "INSERT INTO public.iklim_bulanan (",
        "    kdcpum, nama_kecamatan, periode, suhu_rata2_c, curah_hujan_mm, sumber, is_simulasi",
        ") VALUES",
    ]
    value_tuples = []
    for row in seed_rows:
        value_tuples.append(
            f"    ({sql_str(row['kdcpum'])}, {sql_str(row['nama_kecamatan'])}, "
            f"{sql_str(row['periode'])}, {row['suhu_rata2_c']:.2f}, {row['curah_hujan_mm']:.1f}, "
            f"{sql_str(row['sumber'])}, FALSE)"
        )
    iklim_lines.append(",\n".join(value_tuples))
    iklim_lines.extend(
        [
            "ON CONFLICT (kdcpum, periode) DO UPDATE SET",
            "    nama_kecamatan = EXCLUDED.nama_kecamatan,",
            "    suhu_rata2_c = EXCLUDED.suhu_rata2_c,",
            "    curah_hujan_mm = EXCLUDED.curah_hujan_mm,",
            "    sumber = EXCLUDED.sumber,",
            "    is_simulasi = EXCLUDED.is_simulasi,",
            "    updated_at = NOW();",
            "",
        ]
    )
    with open("sql/03_seed_iklim_bulanan.sql", "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(iklim_lines))

    # Write data/iklim_bulanan_seed.json
    with open("data/iklim_bulanan_seed.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(seed_rows, f, indent=2, ensure_ascii=False)

    # Write data/contoh_demo_2026_11.csv
    with open("data/contoh_demo_2026_11.csv", "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "kdcpum",
                "nama_kecamatan",
                "periode",
                "suhu_rata2_c",
                "curah_hujan_mm",
                "sumber",
                "is_simulasi",
            ],
        )
        writer.writeheader()
        writer.writerows(demo_rows)

    # 4. Write sql/04_seed_titik_rth.sql (483 points)
    rth_source = "Ekstraksi RTH Eksisting (Sentinel-2 / QGIS)"
    kategori_map = {
        "vegetasi": "Vegetasi",
        "padang rumput": "Padang Rumput",
        "rawa": "Rawa",
    }
    rth_lines = [
        f"-- Seed {len(rth_geojson['features'])} Titik RTH Eksisting Kota Bandar Lampung",
        "",
        f"DELETE FROM public.titik_rth WHERE sumber = {sql_str(rth_source)};",
        "",
        "INSERT INTO public.titik_rth (",
        "    nama_rth, kategori, luas_m2, keterangan, sumber, is_simulasi, lat, lon, geom",
        ") VALUES",
    ]
    rth_tuples = []
    for idx, ft in enumerate(rth_geojson["features"], 1):
        p = ft.get("properties") or {}
        raw_tl = str(p.get("TL") or "vegetasi").strip().lower()
        kategori = kategori_map.get(raw_tl, raw_tl.title())
        nama_rth = f"RTH {kategori} #{idx:03d}"
        lon, lat = ft["geometry"]["coordinates"][:2]
        lon_r = round(float(lon), 6)
        lat_r = round(float(lat), 6)
        ket = f"DN={p.get('DN', '-')}; Kelas={kategori}"
        rth_tuples.append(
            f"    ({sql_str(nama_rth)}, {sql_str(kategori)}, NULL, {sql_str(ket)}, "
            f"{sql_str(rth_source)}, FALSE, {lat_r:.6f}, {lon_r:.6f}, "
            f"ST_SetSRID(ST_MakePoint({lon_r:.6f}, {lat_r:.6f}), 4326))"
        )
    rth_lines.append(",\n".join(rth_tuples) + ";\n")

    with open("sql/04_seed_titik_rth.sql", "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(rth_lines))

    # 5. Optimize data/p6_jalan_pendukung.geojson
    jalan_slim = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    k: ft["properties"].get(k)
                    for k in ("name", "highway", "panjang_m")
                    if ft["properties"].get(k) is not None
                },
                "geometry": {
                    "type": ft["geometry"]["type"],
                    "coordinates": round_coords(ft["geometry"]["coordinates"], 5),
                },
            }
            for ft in jalan_geojson["features"]
        ],
    }
    with open("data/p6_jalan_pendukung.geojson", "w", encoding="utf-8", newline="\n") as f:
        json.dump(jalan_slim, f, separators=(",", ":"), ensure_ascii=False)

    # 6. Remove redundant tipologi.geojson if present
    if os.path.exists("data/tipologi.geojson"):
        os.remove("data/tipologi.geojson")

    # Summary stats
    for path in [
        "sql/01_schema_and_rpc.sql",
        "sql/02_seed_kecamatan.sql",
        "sql/03_seed_iklim_bulanan.sql",
        "sql/04_seed_titik_rth.sql",
        "data/iklim_bulanan_seed.json",
        "data/contoh_demo_2026_11.csv",
        "data/p6_jalan_pendukung.geojson",
    ]:
        print(f"Generated {path}: {os.path.getsize(path):,} bytes")
    print(f"Counts -> kecamatan: {len(kec_geojson['features'])}, iklim_seed: {len(seed_rows)}, demo_csv: {len(demo_rows)}, titik_rth: {len(rth_tuples)}, jalan: {len(jalan_slim['features'])}")


if __name__ == "__main__":
    main()