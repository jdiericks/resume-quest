// A small text-only PDF writer, enough for a resume: two built-in fonts, wrapped lines, bullets, page breaks. No dependency.
// shortcut: no embedded fonts, so only Latin-1 text prints; anything else becomes "?". Use a PDF library if the resume ever needs more.
const W = 612, H = 792; // US Letter, in points
// Helvetica advance widths for characters 32 to 126, in thousandths of the font size
const WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const widthOf = (s, size, bold) => [...s].reduce((n, c) => n + (WIDTHS[c.charCodeAt(0) - 32] ?? 556), 0) / 1000 * size * (bold ? 1.07 : 1);
// what the two fonts can print: Latin-1, with the common typographic characters folded to plain ones
const latin = s => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/[•●]/g, '·').replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
const pdfString = s => `(${s.replace(/[\\()]/g, c => '\\' + c)})`;
const wrap = (text, size, bold, max) => {
  const lines = []; let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && widthOf(`${line} ${word}`, size, bold) > max) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  return line ? [...lines, line] : lines;
};

/** blocks: [{ text, size = 10.5, bold = false, before = 0, indent = 0, bullet = false }]. Returns the PDF as a Buffer. */
export function textPdf(blocks, { title = '', author = '', size: base = 10.5, margin: M = 56 } = {}) {
  const pages = [[]]; let y = H - M;
  for (const b of blocks) {
    const size = b.size ? b.size * base / 10.5 : base, lead = size * 1.36, indent = b.indent || 0, lines = wrap(latin(b.text), size, b.bold, W - 2 * M - indent);
    y -= b.before || 0;
    lines.forEach((line, i) => {
      if (y - lead < M) { pages.push([]); y = H - M; }
      y -= lead;
      if (b.bullet && i === 0) pages.at(-1).push(`BT /F1 ${size} Tf ${M + indent - 10} ${y.toFixed(1)} Td ${pdfString('·')} Tj ET`);
      pages.at(-1).push(`BT /${b.bold ? 'F2' : 'F1'} ${size} Tf ${M + indent} ${y.toFixed(1)} Td ${pdfString(line)} Tj ET`);
    });
  }
  const objs = [null, '<< /Type /Catalog /Pages 2 0 R >>', null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title ${pdfString(latin(title))} /Author ${pdfString(latin(author))} >>`];
  const kids = pages.map(ops => {
    const stream = ops.join('\n');
    objs.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${objs.length - 1} 0 R >>`);
    return `${objs.length - 1} 0 R`;
  });
  objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const offsets = [];
  for (let i = 1; i < objs.length; i++) { offsets[i] = Buffer.byteLength(out, 'latin1'); out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n${offsets.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** Markdown (the subset mdToHtml takes) to blocks: # and ## headings, - bullets, paragraphs; bold marks dropped, links written out. */
export function mdBlocks(md) {
  const inline = t => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)').replace(/\s*\[TODO[^\]]*\]/g, '').trim();
  const out = []; let para = [];
  const flush = () => { if (para.length) { out.push({ text: inline(para.join(' ')), before: 5 }); para = []; } };
  for (const raw of String(md || '').split('\n')) {
    const line = raw.trimEnd();
    if (/^#{1,3} /.test(line)) { flush(); const n = line.match(/^#+/)[0].length; out.push({ text: inline(line.slice(n + 1)), size: n === 1 ? 13 : 11.5, bold: true, before: n === 1 ? 14 : 9 }); }
    else if (/^[-*] /.test(line)) { flush(); out.push({ text: inline(line.slice(2)), bullet: true, indent: 14, before: 2 }); }
    else if (/^\d+\. /.test(line)) { flush(); out.push({ text: inline(line), indent: 14, before: 2 }); }
    else if (!line.trim()) flush();
    else if (/^\s+/.test(raw) && out.at(-1)?.indent && !para.length) out.at(-1).text += ' ' + inline(line.trim());
    else para.push(line.trim());
  }
  flush();
  return out.filter(b => b.text);
}
