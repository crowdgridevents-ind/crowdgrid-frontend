import QRCode from 'qrcode';

/**
 * Builds a printable A4 PDF of the passbook: one card per pass, QR code on the left,
 * pass details on the right. Written by hand (no PDF library) so it is small and
 * works offline. QR codes are drawn as vector squares, so they print sharp at any size.
 *
 * Uses the PDF's built-in Helvetica font, which only covers Latin characters:
 * "₹" becomes "Rs." and other scripts are dropped.
 */

const PAGE_W = 595.28; // A4 in points
const PAGE_H = 841.89;
const MARGIN = 36;
const CARD_H = 172;
const CARD_GAP = 12;
const QR_SIZE = 132; // about 47 mm
const FOOTER_H = 28;

// Helvetica glyph widths (1/1000 em) for ASCII 32..126, from the standard AFM metrics
const W = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556,
  556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

/** Make text safe for Helvetica/WinAnsi: rupee sign, dashes, quotes and odd spaces become plain characters. */
export function pdfText(value) {
  return String(value ?? '')
    .replace(/₹\s?/g, 'Rs. ')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00b7/g, '-')
    .replace(/[\u00a0\u2000-\u200b\u202f\u205f]/g, ' ')
    .replace(/[^\x20-\x7e\u00a1-\u00ff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const width = (text, size, bold) => {
  let w = 0;
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    w += c >= 32 && c <= 126 ? W[c - 32] : 556;
  }
  return (w * size * (bold ? 1.08 : 1)) / 1000;
};

/** Split text into lines that fit `max` points wide. */
function wrap(text, size, max, bold) {
  const words = text.split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (width(next, size, bold) <= max) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    // a single word longer than the line: cut it
    let w = word;
    while (width(w, size, bold) > max && w.length > 1) {
      let cut = w.length - 1;
      while (cut > 1 && width(w.slice(0, cut), size, bold) > max) cut -= 1;
      lines.push(w.slice(0, cut));
      w = w.slice(cut);
    }
    line = w;
  }
  if (line) lines.push(line);
  return lines;
}

const esc = (s) =>
  s.replace(/[\\()]/g, (m) => `\\${m}`).replace(/[\u00a1-\u00ff]/g, (m) => `\\${m.charCodeAt(0).toString(8).padStart(3, '0')}`);

const hex = (h) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => v.toFixed(3)).join(' ');
};
const f = (n) => Number(n.toFixed(2));

/** One page's drawing commands. y is measured from the top of the page, like the screen. */
class Page {
  constructor() {
    this.ops = [];
  }
  fill(color) {
    this.ops.push(`${hex(color)} rg`);
  }
  rect(x, y, w, h, color) {
    this.fill(color);
    this.ops.push(`${f(x)} ${f(PAGE_H - y - h)} ${f(w)} ${f(h)} re f`);
  }
  strokeRect(x, y, w, h, color, lw = 1) {
    this.ops.push(`${hex(color)} RG ${lw} w ${f(x)} ${f(PAGE_H - y - h)} ${f(w)} ${f(h)} re S`);
  }
  line(x1, y1, x2, y2, color, lw = 0.75) {
    this.ops.push(`${hex(color)} RG ${lw} w ${f(x1)} ${f(PAGE_H - y1)} m ${f(x2)} ${f(PAGE_H - y2)} l S`);
  }
  /** `y` is the text baseline. */
  text(x, y, str, { size = 10, bold = false, color = '#1b1e28', align = 'left' } = {}) {
    if (!str) return;
    let tx = x;
    if (align === 'right') tx = x - width(str, size, bold);
    this.fill(color);
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${f(tx)} ${f(PAGE_H - y)} Td (${esc(str)}) Tj ET`);
  }
  /** QR modules as black squares; `matrix` is { size, get(row, col) }. */
  qr(x, y, side, matrix) {
    const quiet = 2;
    const cell = side / (matrix.size + quiet * 2);
    this.rect(x, y, side, side, '#ffffff');
    this.fill('#000000');
    for (let r = 0; r < matrix.size; r += 1) {
      // join runs of dark modules in a row into one rectangle
      let c = 0;
      while (c < matrix.size) {
        if (!matrix.get(r, c)) {
          c += 1;
          continue;
        }
        let end = c;
        while (end + 1 < matrix.size && matrix.get(r, end + 1)) end += 1;
        const px = x + (quiet + c) * cell;
        const py = y + (quiet + r) * cell;
        // tiny overlap so no hairline gaps appear between squares
        this.ops.push(`${f(px)} ${f(PAGE_H - py - cell - 0.05)} ${f((end - c + 1) * cell + 0.05)} ${f(cell + 0.05)} re`);
        c = end + 1;
      }
    }
    this.ops.push('f');
  }
}

const defaultQr = (value) => {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' });
  return { size: modules.size, get: (r, c) => !!modules.get(r, c) };
};

/**
 * @param {object} opts
 * @param {Array<object>} opts.cards  [{ label, status, statusTone, title, subtitle, tone, qr, rows: [[key, value]] }]
 * @param {string} opts.name          passbook owner
 * @param {Date}   [opts.now]
 * @param {(value: string) => {size:number, get:(r:number,c:number)=>boolean}} [opts.makeQr]
 * @returns {Uint8Array} PDF bytes
 */
export function buildPassbookPdf({ cards, name, now = new Date(), makeQr = defaultQr }) {
  const pages = [];
  let page = null;
  let y = 0;
  const newPage = () => {
    page = new Page();
    pages.push(page);
    y = MARGIN;
  };
  newPage();

  // Header (first page only)
  const stamp = pdfText(now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }));
  page.rect(MARGIN, y, PAGE_W - MARGIN * 2, 4, '#e36f1e');
  page.text(MARGIN, y + 30, 'CrowdGrid - My Passbook', { size: 20, bold: true, color: '#142b66' });
  page.text(MARGIN, y + 48, `${pdfText(name) || 'Pilgrim'}  |  ${cards.length} ${cards.length === 1 ? 'pass' : 'passes'}  |  Downloaded ${stamp}`, { size: 10, color: '#5b6470' });
  page.text(PAGE_W - MARGIN, y + 30, 'Show each QR at its gate or counter', { size: 9, color: '#5b6470', align: 'right' });
  y += 64;

  const cardW = PAGE_W - MARGIN * 2;
  const bottom = PAGE_H - MARGIN - FOOTER_H;

  for (const card of cards) {
    if (y + CARD_H > bottom) newPage();
    const x = MARGIN;
    page.rect(x, y, cardW, CARD_H, '#ffffff');
    page.strokeRect(x, y, cardW, CARD_H, '#d4d9e3', 0.8);
    page.rect(x, y, 7, CARD_H, card.tone || '#1f3f8f');

    // Left: QR code
    const qrX = x + 7 + 14;
    const qrY = y + (CARD_H - QR_SIZE) / 2;
    try {
      page.qr(qrX, qrY, QR_SIZE, makeQr(card.qr));
    } catch {
      page.strokeRect(qrX, qrY, QR_SIZE, QR_SIZE, '#d4d9e3');
      page.text(qrX + QR_SIZE / 2 - 30, qrY + QR_SIZE / 2, 'QR unavailable', { size: 8, color: '#5b6470' });
    }

    // Divider like a ticket tear
    const divX = qrX + QR_SIZE + 14;
    for (let dy = y + 10; dy < y + CARD_H - 10; dy += 6) page.line(divX, dy, divX, dy + 3, '#c3c9d4', 0.8);

    // Right: details
    const tx = divX + 16;
    const tw = x + cardW - 14 - tx;
    const limit = y + CARD_H - 10;
    let ty = y + 22;
    page.text(tx, ty, pdfText(card.label).toUpperCase(), { size: 8.5, bold: true, color: card.tone || '#1f3f8f' });
    if (card.status) page.text(x + cardW - 14, ty, pdfText(card.status), { size: 8.5, bold: true, color: card.statusTone || '#138a43', align: 'right' });
    ty += 17;
    for (const l of wrap(pdfText(card.title) || 'Pass', 13.5, tw, true).slice(0, 2)) {
      page.text(tx, ty, l, { size: 13.5, bold: true });
      ty += 16;
    }
    const sub = pdfText(card.subtitle);
    if (sub) {
      page.text(tx, ty - 2, wrap(sub, 9.5, tw)[0], { size: 9.5, color: '#5b6470' });
      ty += 12;
    }
    ty += 4;

    const keyW = 66;
    const rows = [['Name', name], ...card.rows];
    for (const [k, v] of rows) {
      const lines = wrap(pdfText(v) || '-', 9, tw - keyW);
      if (ty + 1 > limit) break;
      page.text(tx, ty, pdfText(k), { size: 9, color: '#5b6470' });
      for (let i = 0; i < lines.length; i += 1) {
        if (ty + 1 > limit) break;
        const last = i < lines.length - 1 && ty + 12 + 1 > limit;
        page.text(tx + keyW, ty, last ? `${lines[i].slice(0, -3)}...` : lines[i], { size: 9, bold: k === 'Name' || k === 'Valid' });
        ty += 11.5;
      }
      ty += 1.5;
    }
    y += CARD_H + CARD_GAP;
  }

  // Footers
  pages.forEach((p, i) => {
    const fy = PAGE_H - MARGIN;
    p.line(MARGIN, fy - 14, PAGE_W - MARGIN, fy - 14, '#d4d9e3');
    p.text(MARGIN, fy, 'CrowdGrid passbook. Keep this copy private: anyone holding it can use these passes.', { size: 8, color: '#5b6470' });
    p.text(PAGE_W - MARGIN, fy, `Page ${i + 1} of ${pages.length}`, { size: 8, color: '#5b6470', align: 'right' });
  });

  // Assemble the file
  const objs = [];
  const add = (body) => {
    objs.push(body);
    return objs.length;
  };
  const catalog = add(null);
  const pagesObj = add(null);
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = pages.map((p) => {
    const stream = p.ops.join('\n');
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    return add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`);
  });
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const info = add(`<< /Title (${esc(`CrowdGrid passbook - ${pdfText(name)}`)}) /Producer (CrowdGrid) >>`);

  // Everything above is single-byte (ASCII plus octal escapes), so string length = byte length
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 255;
  return bytes;
}

/** Build the PDF and hand it to the browser as a download. */
export function downloadPassbookPdf(opts, fileName) {
  const bytes = buildPassbookPdf(opts);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
