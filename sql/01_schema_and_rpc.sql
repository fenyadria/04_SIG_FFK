-- Skema Database PostgreSQL + PostGIS, RLS, dan Fungsi RPC Spasial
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
    periode TEXT NOT NULL CHECK (periode ~ '^\d{4}-\d{2}$'),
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