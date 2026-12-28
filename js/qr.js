/**
 * Pure-JS ISO/IEC 18004 QR Code Generator (Zero Dependencies)
 * Supports Versions 1–10, Byte mode (UTF-8), Error Correction Levels L/M/Q/H.
 * Outputs either a crisp SVG string, draws to a <canvas>, or returns a PNG data URL.
 */
(function (global) {
  'use strict';

  // GF(256) log / exp tables with primitive polynomial 0x11D
  const EXP = new Array(512);
  const LOG = new Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const root = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], root);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = data.slice();
    for (let i = 0; i < ecCount; i++) res.push(0);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Error correction table for Versions 1..10, Levels L(1), M(0), Q(3), H(2)
  // Entry: [totalDataCodewords, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
  const EC_TABLE = {
    L: {
      1: [19, 7, 1, 19, 0, 0],
      2: [34, 10, 1, 34, 0, 0],
      3: [55, 15, 1, 55, 0, 0],
      4: [80, 20, 1, 80, 0, 0],
      5: [108, 26, 1, 108, 0, 0],
      6: [136, 18, 2, 68, 0, 0],
      7: [156, 20, 2, 78, 0, 0],
      8: [194, 24, 2, 97, 0, 0],
      9: [232, 30, 2, 116, 0, 0],
      10: [274, 18, 2, 68, 2, 69]
    },
    M: {
      1: [16, 10, 1, 16, 0, 0],
      2: [28, 16, 1, 28, 0, 0],
      3: [44, 26, 1, 44, 0, 0],
      4: [64, 18, 2, 32, 0, 0],
      5: [86, 24, 2, 43, 0, 0],
      6: [108, 16, 4, 27, 0, 0],
      7: [124, 18, 4, 31, 0, 0],
      8: [154, 22, 2, 38, 2, 39],
      9: [182, 22, 3, 36, 2, 37],
      10: [216, 26, 4, 43, 1, 44]
    },
    Q: {
      1: [13, 13, 1, 13, 0, 0],
      2: [22, 22, 1, 22, 0, 0],
      3: [34, 18, 2, 17, 0, 0],
      4: [48, 26, 2, 24, 0, 0],
      5: [62, 18, 2, 15, 2, 16],
      6: [76, 24, 4, 19, 0, 0],
      7: [88, 18, 2, 14, 4, 15],
      8: [110, 22, 4, 18, 2, 19],
      9: [132, 20, 4, 16, 4, 17],
      10: [154, 24, 6, 19, 2, 20]
    },
    H: {
      1: [9, 17, 1, 9, 0, 0],
      2: [16, 28, 1, 16, 0, 0],
      3: [26, 22, 2, 13, 0, 0],
      4: [36, 16, 4, 9, 0, 0],
      5: [46, 22, 2, 11, 2, 12],
      6: [60, 28, 4, 15, 0, 0],
      7: [66, 26, 4, 13, 1, 14],
      8: [86, 26, 4, 14, 2, 15],
      9: [100, 24, 4, 12, 4, 13],
      10: [122, 28, 6, 15, 2, 16]
    }
  };

  const ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50]
  };

  const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

  function bchFormatInfo(ecLevel, mask) {
    const data = (EC_FORMAT_BITS[ecLevel] << 3) | mask;
    let d = data << 10;
    const poly = 0x537;
    for (let i = 4; i >= 0; i--) {
      if (d & (1 << (i + 10))) d ^= poly << i;
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersionInfo(version) {
    let d = version << 12;
    const poly = 0x1f25;
    for (let i = 5; i >= 0; i--) {
      if (d & (1 << (i + 12))) d ^= poly << i;
    }
    return (version << 12) | d;
  }

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) {
        bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return bytes;
  }

  function chooseVersion(byteLen, ecLevel) {
    const table = EC_TABLE[ecLevel];
    for (let v = 1; v <= 10; v++) {
      const totalData = table[v][0];
      const countBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= totalData * 8) return v;
    }
    return null;
  }

  function encodeDataCodewords(bytes, version, ecLevel) {
    const totalData = EC_TABLE[ecLevel][version][0];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    // Byte mode indicator: 0100
    pushBits(0b0100, 4);
    const countBits = version <= 9 ? 8 : 16;
    pushBits(bytes.length, countBits);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalData * 8;
    const terminatorLen = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < terminatorLen; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }
    const pad = [0xec, 0x11];
    let p = 0;
    while (codewords.length < totalData) {
      codewords.push(pad[p++ % 2]);
    }
    return codewords;
  }

  function interleaveBlocks(codewords, version, ecLevel) {
    const [, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = EC_TABLE[ecLevel][version];
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;

    for (let i = 0; i < g1Blocks; i++) {
      const blk = codewords.slice(offset, offset + g1Data);
      offset += g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }
    for (let i = 0; i < g2Blocks; i++) {
      const blk = codewords.slice(offset, offset + g2Data);
      offset += g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }

    const result = [];
    const maxDataLen = Math.max(g1Data, g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) result.push(blk[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of ecBlocks) {
        if (i < blk.length) result.push(blk[i]);
      }
    }
    return result;
  }

  function createMatrix(size) {
    return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  }

  function placeFinder(mat, row, col) {
    const size = mat.length;
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const onOuter = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        mat[rr][cc] = inBorder ? 0 : onOuter || inCore ? 1 : 0;
      }
    }
  }

  function placeAlignment(mat, row, col) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
        mat[row + r][col + c] = dark ? 1 : 0;
      }
    }
  }

  function buildBaseMatrix(version) {
    const size = version * 4 + 17;
    const mat = createMatrix(size);

    placeFinder(mat, 0, 0);
    placeFinder(mat, 0, size - 7);
    placeFinder(mat, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0 ? 1 : 0;
      if (mat[6][i] === -1) mat[6][i] = bit;
      if (mat[i][6] === -1) mat[i][6] = bit;
    }

    // Alignment patterns
    const pos = ALIGN_POS[version];
    for (let i = 0; i < pos.length; i++) {
      for (let j = 0; j < pos.length; j++) {
        const r = pos[i];
        const c = pos[j];
        if (mat[r][c] !== -1) continue;
        placeAlignment(mat, r, c);
      }
    }

    // Dark module
    mat[4 * version + 9][8] = 1;

    // Reserve format info cells
    for (let i = 0; i <= 8; i++) {
      if (mat[8][i] === -1) mat[8][i] = 2;
      if (mat[i][8] === -1) mat[i][8] = 2;
    }
    for (let i = 0; i < 8; i++) {
      if (mat[8][size - 1 - i] === -1) mat[8][size - 1 - i] = 2;
    }
    for (let i = 0; i < 7; i++) {
      if (mat[size - 1 - i][8] === -1) mat[size - 1 - i][8] = 2;
    }

    // Version info for v >= 7
    if (version >= 7) {
      const vBits = bchVersionInfo(version);
      for (let i = 0; i < 18; i++) {
        const bit = (vBits >> i) & 1;
        const a = Math.floor(i / 3);
        const b = i % 3;
        mat[size - 11 + b][a] = bit;
        mat[a][size - 11 + b] = bit;
      }
    }

    return mat;
  }

  function applyMaskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function placeFormatBits(mat, ecLevel, mask) {
    const size = mat.length;
    const f = bchFormatInfo(ecLevel, mask);

    // Top-left horizontal & vertical
    const coordsA = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (f >> (14 - i)) & 1;
      const [r, c] = coordsA[i];
      mat[r][c] = bit;
    }

    // Split bottom-left vertical (bits 14..8) & top-right horizontal (bits 7..0)
    for (let i = 0; i < 7; i++) {
      mat[size - 1 - i][8] = (f >> (14 - i)) & 1;
    }
    for (let i = 0; i < 8; i++) {
      mat[8][size - 8 + i] = (f >> (7 - i)) & 1;
    }
  }

  function placeDataAndMask(base, dataBytes, ecLevel, mask) {
    const size = base.length;
    const mat = base.map((row) => Int8Array.from(row));
    const totalBits = dataBytes.length * 8;
    let bitIdx = 0;
    let upward = true;

    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--; // Skip vertical timing pattern
      for (let i = 0; i < size; i++) {
        const r = upward ? size - 1 - i : i;
        for (let k = 0; k < 2; k++) {
          const c = col - k;
          if (mat[r][c] !== -1) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (dataBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          if (applyMaskFn(mask, r, c)) bit ^= 1;
          mat[r][c] = bit;
        }
      }
      upward = !upward;
    }

    placeFormatBits(mat, ecLevel, mask);
    return mat;
  }

  function penaltyScore(mat) {
    const n = mat.length;
    let score = 0;

    // Rule 1: consecutive modules in rows and columns
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (mat[r][c] === mat[r][c - 1]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (mat[r][c] === mat[r - 1][c]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
    }

    // Rule 3: finder-like patterns
    const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c <= n - 11; c++) {
        let m1 = true, m2 = true, v1 = true, v2 = true;
        for (let k = 0; k < 11; k++) {
          if (mat[r][c + k] !== pat1[k]) m1 = false;
          if (mat[r][c + k] !== pat2[k]) m2 = false;
          if (mat[c + k][r] !== pat1[k]) v1 = false;
          if (mat[c + k][r] !== pat2[k]) v2 = false;
        }
        if (m1 || m2) score += 40;
        if (v1 || v2) score += 40;
      }
    }

    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (mat[r][c]) dark++;
    }
    const pct = (dark * 100) / (n * n);
    const prev = Math.floor(pct / 5) * 5;
    const next = prev + 5;
    score += Math.min(Math.abs(prev - 50) / 5, Math.abs(next - 50) / 5) * 10;

    return score;
  }

  function generate(text, options) {
    const opts = options || {};
    let ecLevel = (opts.ecLevel || 'M').toUpperCase();
    const bytes = toUtf8Bytes(String(text));
    let version = chooseVersion(bytes.length, ecLevel);
    if (!version && ecLevel !== 'L') {
      ecLevel = 'L';
      version = chooseVersion(bytes.length, 'L');
    }
    if (!version) {
      throw new Error('QR payload too long (max 271 UTF-8 bytes)');
    }

    const codewords = encodeDataCodewords(bytes, version, ecLevel);
    const interleaved = interleaveBlocks(codewords, version, ecLevel);
    const base = buildBaseMatrix(version);

    let bestMat = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const candidate = placeDataAndMask(base, interleaved, ecLevel, mask);
      const s = penaltyScore(candidate);
      if (s < bestScore) {
        bestScore = s;
        bestMat = candidate;
      }
    }

    return { matrix: bestMat, size: bestMat.length, version, ecLevel };
  }

  function toSVG(text, options) {
    const opts = options || {};
    const margin = opts.margin != null ? opts.margin : 3;
    const fg = opts.color || '#1F1814';
    const bg = opts.background || '#FFFFFF';
    const sizePx = opts.size || 240;
    const rounded = Boolean(opts.rounded);
    const logoUrl = opts.logoUrl || '';
    const ecOpts = logoUrl ? { ...opts, ecLevel: 'H' } : opts;
    const { matrix, size } = generate(text, ecOpts);
    const total = size + margin * 2;

    let path = '';
    const r = rounded ? 0.35 : 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!matrix[y][x]) continue;
        const px = x + margin;
        const py = y + margin;
        if (rounded) {
          path += `M${px + r},${py}h${1 - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${1 - 2 * r}a${r},${r} 0 0 1 -${r},${r}h-${1 - 2 * r}a${r},${r} 0 0 1 -${r},-${r}v-${1 - 2 * r}a${r},${r} 0 0 1 ${r},-${r}z`;
        } else {
          path += `M${px},${py}h1v1h-1z`;
        }
      }
    }

    let logoOverlay = '';
    if (logoUrl && (logoUrl.startsWith('http') || logoUrl.startsWith('data:image/'))) {
      const box = total * 0.22;
      const bx = (total - box) / 2;
      const pad = box * 0.14;
      const safeUrl = logoUrl.replace(/"/g, '&quot;').replace(/</g, '&lt;');
      const clipId = `qrclip_${Math.random().toString(36).slice(2, 7)}`;
      logoOverlay = `<defs><clipPath id="${clipId}"><rect x="${bx + pad}" y="${bx + pad}" width="${box - pad * 2}" height="${box - pad * 2}" rx="${box * 0.18}"/></clipPath></defs><rect x="${bx}" y="${bx}" width="${box}" height="${box}" rx="${box * 0.22}" fill="#FFFFFF" stroke="#E5D9C9" stroke-width="${total * 0.008}"/><image href="${safeUrl}" x="${bx + pad}" y="${bx + pad}" width="${box - pad * 2}" height="${box - pad * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="${rounded ? 'geometricPrecision' : 'crispEdges'}" role="img" aria-label="QR Code"><rect width="${total}" height="${total}" fill="${bg}"/><path d="${path}" fill="${fg}"/>${logoOverlay}</svg>`;
  }

  function toCanvas(text, canvas, options) {
    const opts = options || {};
    const margin = opts.margin != null ? opts.margin : 4;
    const fg = opts.color || '#1F1814';
    const bg = opts.background || '#FFFFFF';
    const px = opts.size || 512;
    const { matrix, size } = generate(text, opts);
    const total = size + margin * 2;
    const scale = px / total;

    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = fg;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (matrix[y][x]) {
          const rx = Math.floor((x + margin) * scale);
          const ry = Math.floor((y + margin) * scale);
          const rw = Math.ceil((x + margin + 1) * scale) - rx;
          const rh = Math.ceil((y + margin + 1) * scale) - ry;
          ctx.fillRect(rx, ry, rw, rh);
        }
      }
    }
    return canvas;
  }

  function toStandeePNG(opts) {
    const {
      url,
      restaurantName = 'Saffron & Ember',
      tagline = 'Scan to view menu & order at your table',
      tableName = 'Table 1',
      tableCode = 'T-01',
      zone = 'Main Hall',
      seats = 4,
      accent = '#C84B31',
      fg = '#1F1814'
    } = opts;

    const w = 900;
    const h = 1260;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Linen card background
    ctx.fillStyle = '#FAF6F0';
    ctx.fillRect(0, 0, w, h);

    // Outer subtle border
    ctx.strokeStyle = '#E4D8C8';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, w - 72, h - 72);

    // Top accent bar
    ctx.fillStyle = accent;
    ctx.fillRect(36, 36, w - 72, 18);

    // Restaurant name
    ctx.fillStyle = fg;
    ctx.font = '700 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(restaurantName, w / 2, 145);

    ctx.fillStyle = '#736357';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('TABLE QR ORDERING', w / 2, 190);

    // Divider line
    ctx.strokeStyle = '#DFD1BF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(220, 228);
    ctx.lineTo(w - 220, 228);
    ctx.stroke();

    // Table badge pill
    const pillW = 360;
    const pillH = 84;
    const pillX = (w - pillW) / 2;
    const pillY = 266;
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 42);
    ctx.fill();

    ctx.fillStyle = '#FAF6F0';
    ctx.font = '700 40px system-ui, -apple-system, sans-serif';
    ctx.fillText(tableName.toUpperCase(), w / 2, pillY + 56);

    ctx.fillStyle = '#6B5C51';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${zone}  •  ${seats} Seats  •  Code ${tableCode}`, w / 2, 396);

    // White QR container
    const qrBox = 540;
    const qrX = (w - qrBox) / 2;
    const qrY = 440;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(31, 24, 20, 0.08)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.beginPath();
    ctx.roundRect(qrX, qrY, qrBox, qrBox, 32);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#E8DDD0';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Render crisp QR into offscreen canvas
    const qrCanvas = document.createElement('canvas');
    toCanvas(url, qrCanvas, { size: 460, margin: 2, color: fg, background: '#FFFFFF', ecLevel: 'M' });
    ctx.drawImage(qrCanvas, qrX + 40, qrY + 40, 460, 460);

    // Call to action
    ctx.fillStyle = accent;
    ctx.font = '700 30px Georgia, serif';
    ctx.fillText('Point your phone camera here', w / 2, 1055);

    ctx.fillStyle = '#5B4D43';
    ctx.font = '400 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(tagline, w / 2, 1102);

    ctx.fillStyle = '#9A8B7E';
    ctx.font = '400 18px ui-monospace, SFMono-Regular, monospace';
    const shortUrl = url.length > 58 ? url.slice(0, 55) + '…' : url;
    ctx.fillText(shortUrl, w / 2, 1170);

    return canvas.toDataURL('image/png');
  }

  global.QRCodeGen = { generate, toSVG, toCanvas, toStandeePNG };
})(window);
