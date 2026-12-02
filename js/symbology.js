import { warnaDariBreaks } from "./classification.js";

export function ekstrakNilai(props = {}, kandidatField = []) {
    for (const field of kandidatField) {
        const val = props[field];
        if (val !== null && val !== undefined && String(val).trim() !== "") {
            return String(val).trim();
        }
    }
    return "";
}

// Palet Sequential 5 Kelas untuk P3, P4, dan P5
export const PALET_NDVI = ["#fef08a", "#d9f99d", "#86efac", "#22c55e", "#14532d"];
export const PALET_NDBI = ["#f1f5f9", "#fed7aa", "#fb923c", "#dc2626", "#7f1d1d"];
export const PALET_KEPADATAN = ["#fffbeb", "#fde68a", "#f59e0b", "#d97706", "#78350f"];
export const PALET_LST = ["#fef9c3", "#fed7aa", "#fb923c", "#ea580c", "#9a3412"];

export const PALET_PRIORITAS = ["#fff5f5", "#fecaca", "#f87171", "#dc2626", "#7f1d1d"];
export const PALET_SUHU_5 = ["#fef9c3", "#fed7aa", "#fb923c", "#ea580c", "#9a3412"];
export const PALET_HUJAN_5 = ["#eff6ff", "#bfdbfe", "#60a5fa", "#2563eb", "#1e3a8a"];

export function getPaletP3(metricKey) {
    switch (metricKey) {
        case "ndvi_mean":
            return PALET_NDVI;
        case "ndbi_mean":
            return PALET_NDBI;
        case "kepadatan_km2":
            return PALET_KEPADATAN;
        case "lst_mean":
            return PALET_LST;
        default:
            return PALET_PRIORITAS;
    }
}

export function getColorTipologi(tipologi) {
    switch (tipologi) {
        case "T1 - Pusat Perkotaan":
            return "#991b1b";
        case "T2 - Perkotaan Padat":
            return "#e31a1c";
        case "T3 - Perkotaan Berkembang":
            return "#ff7f00";
        case "T4 - Peri-Urban":
            return "#a855f7";
        case "T5 - Perbukitan dan Vegetasi":
            return "#33a02c";
        case "T6 - Pesisir dan Industri":
            return "#1f78b4";
        default:
            return "#94a3b8";
    }
}

export const FIELD_TUTUPAN = ["tl", "TL", "Kelas", "kelas", "Tutupan", "tutupan", "keterangan", "REMARK", "nama_kelas"];

export function warnaTutupanLahan(props = {}) {
    const label = ekstrakNilai(props, FIELD_TUTUPAN).toLowerCase();

    if (label.includes("air") || label.includes("sungai") || label.includes("waduk")) return "#0284c7";
    if (label.includes("vegetasi") || label.includes("hutan") || label.includes("belukar")) return "#15803d";
    if (label.includes("rumput") || label.includes("padang")) return "#84cc16";
    if (label.includes("rawa")) return "#0d9488";
    if (label.includes("pertanian") || label.includes("sawah") || label.includes("kebun")) return "#eab308";
    if (label.includes("terbuka") || label.includes("kosong")) return "#d97706";
    if (label.includes("terbangun") || label.includes("permukiman") || label.includes("bangunan")) return "#dc2626";
    if (label.includes("awan") || label.includes("cloud")) return "#e2e8f0";

    return "#9ca3af";
}

export function warnaJenksAtauEqual(val, breaks = []) {
    return warnaDariBreaks(val, breaks, "#cbd5e1");
}

export function labelKelasPrioritas(skor) {
    const s = Number(skor);
    if (!Number.isFinite(s)) return "-";
    if (s >= 0.8) return "Sangat Tinggi";
    if (s >= 0.6) return "Tinggi";
    if (s >= 0.4) return "Sedang";
    if (s >= 0.2) return "Rendah";
    return "Sangat Rendah";
}

export function gayaTitikRth(props = {}) {
    const sumber = String(props.sumber || "").toLowerCase();
    const isDigitasi = !sumber.includes("ekstraksi");
    const isSimulasi = Boolean(props.is_simulasi);

    if (isSimulasi) {
        return {
            radius: 7,
            fillColor: "#f59e0b",
            color: "#78350f",
            weight: 1.5,
            opacity: 1,
            fillOpacity: 0.92
        };
    }

    if (isDigitasi) {
        return {
            radius: 7,
            fillColor: "#10b981",
            color: "#064e3b",
            weight: 1.5,
            opacity: 1,
            fillOpacity: 0.95
        };
    }

    return {
        radius: 4.5,
        fillColor: "#14532d",
        color: "#ffffff",
        weight: 1,
        opacity: 1,
        fillOpacity: 0.86
    };
}

export const FIELD_JALAN = [
    "highway", "HIGHWAY", "fclass", "FCLASS",
    "Fungsi", "fungsi", "Kelas", "kelas", "REMARK", "kategori"
];

export const FIELD_NAMA_JALAN = ["name", "NAME", "NAMOBJ", "Nama_Jalan", "nama_jalan", "street", "REMARK"];

export function labelKelasJalan(props = {}) {
    const kelas = ekstrakNilai(props, FIELD_JALAN).toLowerCase();

    if (kelas === "trunk" || kelas === "trunk_link" || kelas.includes("utama") || kelas.includes("strategis")) {
        return "Jalan Utama / Koridor Strategis";
    }
    if (kelas === "primary" || kelas === "primary_link" || kelas.includes("arteri") || kelas.includes("primer")) {
        return "Jalan Arteri (Primer)";
    }
    if (kelas === "secondary" || kelas === "secondary_link" || kelas.includes("kolektor") || kelas.includes("sekunder")) {
        return "Jalan Kolektor (Sekunder)";
    }
    if (kelas === "tertiary" || kelas === "tertiary_link" || kelas.includes("tersier") || kelas.includes("penghubung")) {
        return "Jalan Penghubung (Tersier)";
    }
    if (kelas === "unclassified" || kelas.includes("lokal")) {
        return "Jalan Lokal / Penghubung Kecil";
    }
    if (kelas === "residential" || kelas.includes("lingkungan") || kelas.includes("permukiman")) {
        return "Jalan Lingkungan / Permukiman";
    }

    return ekstrakNilai(props, FIELD_JALAN) || "-";
}

export function gayaJalanPendukung(props = {}) {
    const kelas = ekstrakNilai(props, FIELD_JALAN).toLowerCase();

    if (kelas === "trunk" || kelas === "trunk_link" || kelas.includes("utama") || kelas.includes("strategis")) {
        return { color: "#7f1d1d", weight: 4, opacity: 0.92 };
    }
    if (kelas === "primary" || kelas === "primary_link" || kelas.includes("arteri") || kelas.includes("primer")) {
        return { color: "#ea580c", weight: 3, opacity: 0.9 };
    }
    if (kelas === "secondary" || kelas === "secondary_link" || kelas.includes("kolektor") || kelas.includes("sekunder")) {
        return { color: "#eab308", weight: 2.3, opacity: 0.88 };
    }
    if (kelas === "tertiary" || kelas === "tertiary_link" || kelas.includes("tersier") || kelas.includes("penghubung")) {
        return { color: "#fde047", weight: 1.8, opacity: 0.85 };
    }
    if (kelas === "unclassified" || kelas.includes("lokal")) {
        return { color: "#64748b", weight: 1.2, opacity: 0.78 };
    }
    if (kelas === "residential" || kelas.includes("lingkungan") || kelas.includes("permukiman")) {
        return { color: "#cbd5e1", weight: 0.8, opacity: 0.7 };
    }

    return { color: "#94a3b8", weight: 1.0, opacity: 0.75 };
}