export function hitungEqualInterval(values = [], numClasses = 5, palette = []) {
    const valid = values.map(Number).filter((n) => Number.isFinite(n));
    if (!valid.length) {
        return { min: null, max: null, breaks: [], method: "Equal Interval" };
    }

    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const count = Math.max(1, numClasses);

    if (min === max) {
        const warna = palette[Math.floor(palette.length / 2)] || "#2563eb";
        return {
            min,
            max,
            method: "Equal Interval",
            breaks: [{ index: 0, bawah: min, atas: max, warna }]
        };
    }

    const step = (max - min) / count;
    const breaks = [];
    for (let i = 0; i < count; i += 1) {
        const bawah = min + i * step;
        const atas = i === count - 1 ? max : min + (i + 1) * step;
        const warna = palette[i] || palette[palette.length - 1] || "#2563eb";
        breaks.push({ index: i, bawah, atas, warna });
    }

    return { min, max, method: "Equal Interval", breaks };
}

function pilihWarnaUntukKelas(numKelas, palette) {
    if (!palette.length) return [];
    if (numKelas >= palette.length) {
        return Array.from({ length: numKelas }, (_, i) => palette[Math.min(i, palette.length - 1)]);
    }
    if (numKelas === 1) {
        return [palette[Math.floor(palette.length / 2)]];
    }
    return Array.from({ length: numKelas }, (_, i) => {
        const idx = Math.round((i * (palette.length - 1)) / (numKelas - 1));
        return palette[idx];
    });
}

/**
 * Algoritma Fisher-Jenks Natural Breaks untuk n data ke dalam k kelas.
 * Menghasilkan rentang kelas yang meminimalkan varians intra-kelas.
 */
export function hitungJenks(values = [], numClasses = 5, palette = []) {
    const sorted = values
        .map(Number)
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);

    if (!sorted.length) {
        return { min: null, max: null, breaks: [], method: "Natural Breaks (Jenks)" };
    }

    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const uniqueCount = new Set(sorted).size;
    const k = Math.min(Math.max(1, numClasses), uniqueCount);

    if (k <= 1) {
        const warna = palette[Math.floor(palette.length / 2)] || "#2563eb";
        return {
            min,
            max,
            method: "Natural Breaks (Jenks)",
            breaks: [{ index: 0, bawah: min, atas: max, warna }]
        };
    }

    const n = sorted.length;
    const lowerClassLimits = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
    const varianceCombinations = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));

    for (let i = 1; i <= k; i += 1) {
        lowerClassLimits[1][i] = 1;
        varianceCombinations[1][i] = 0;
        for (let j = 2; j <= n; j += 1) {
            varianceCombinations[j][i] = Infinity;
        }
    }

    for (let l = 2; l <= n; l += 1) {
        let sum = 0;
        let sumSquares = 0;
        let w = 0;
        let variance = 0;

        for (let m = 1; m <= l; m += 1) {
            const lowerClassLimit = l - m + 1;
            const val = sorted[lowerClassLimit - 1];
            w += 1;
            sum += val;
            sumSquares += val * val;
            variance = sumSquares - (sum * sum) / w;

            const i4 = lowerClassLimit - 1;
            if (i4 !== 0) {
                for (let j = 2; j <= k; j += 1) {
                    if (varianceCombinations[l][j] >= variance + varianceCombinations[i4][j - 1]) {
                        lowerClassLimits[l][j] = lowerClassLimit;
                        varianceCombinations[l][j] = variance + varianceCombinations[i4][j - 1];
                    }
                }
            }
        }
        lowerClassLimits[l][1] = 1;
        varianceCombinations[l][1] = variance;
    }

    const thresholds = new Array(k + 1).fill(0);
    thresholds[k] = sorted[n - 1];
    thresholds[0] = sorted[0];

    let kCount = n;
    for (let j = k; j >= 2; j -= 1) {
        const id = lowerClassLimits[kCount][j] - 1;
        thresholds[j - 1] = sorted[id];
        kCount = lowerClassLimits[kCount][j] - 1;
    }

    const colors = pilihWarnaUntukKelas(k, palette);
    const breaks = [];
    for (let i = 0; i < k; i += 1) {
        breaks.push({
            index: i,
            bawah: thresholds[i],
            atas: thresholds[i + 1],
            warna: colors[i] || "#2563eb"
        });
    }

    return { min, max, method: "Natural Breaks (Jenks)", breaks };
}

export function warnaDariBreaks(val, breaks = [], fallbackColor = "#cbd5e1") {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallbackColor;
    if (!breaks || !breaks.length) return fallbackColor;

    for (let i = 0; i < breaks.length; i += 1) {
        const b = breaks[i];
        const isFirst = i === 0;
        const isLast = i === breaks.length - 1;
        if (isFirst && num <= b.atas) return b.warna;
        if (num > b.bawah && (isLast ? num <= b.atas : num <= b.atas)) {
            return b.warna;
        }
    }
    return breaks[breaks.length - 1].warna;
}