const encoder = new TextEncoder();

function jpegPdf(pages) {
  const parts = [];
  const offsets = [0];
  let size = 0;
  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(bytes);
    size += bytes.length;
  }
  function object(id, ...content) {
    offsets[id] = size;
    append(id + ' 0 obj\n');
    content.forEach(append);
    append('\nendobj\n');
  }
  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' +
    pages.map((_, i) => (3 + 3*i) + ' 0 R').join(' ') + '] >>');
  pages.forEach((jpeg, i) => {
    const id = 3 + 3*i;
    const paint = 'q 595.28 0 0 841.89 0 0 cm /PageImage Do Q\n';
    object(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /PageImage ' +
      (id+1) + ' 0 R >> >> /Contents ' + (id+2) + ' 0 R >>');
    object(id+1, '<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
      jpeg.length + ' >>\nstream\n', jpeg, '\nendstream');
    object(id+2, '<< /Length ' + paint.length + ' >>\nstream\n', paint, 'endstream');
  });
  const xref = size;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

export async function quotationPdf({ title, company, contact, logo, blocks }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1190;
  canvas.height = 1684;
  const context = canvas.getContext('2d');
  const pages = [];
  const navy = '#132c41';
  let y;
  let mark;
  if (logo) {
    mark = new Image();
    mark.src = logo;
    await mark.decode();
  }
  function text(value, x, top, size = 29, color = navy, weight = 400) {
    context.font = weight + ' ' + size + 'px Arial';
    context.fillStyle = color;
    context.direction = 'rtl';
    context.textAlign = 'right';
    context.textBaseline = 'top';
    context.fillText(value, x, top, x - 62);
  }
  function startPage() {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 1190, 1684);
    context.fillStyle = navy;
    context.fillRect(58, 58, 1074, 148);
    text(company, 1098, 84, 38, '#fff', 700);
    text(title, 1098, 140, 30, '#d6f2f0', 700);
    if (mark) {
      const scale = Math.min(180 / mark.width, 100 / mark.height);
      context.fillStyle = '#fff';
      context.fillRect(82, 76, 204, 112);
      context.drawImage(mark, 184-mark.width*scale/2, 132-mark.height*scale/2, mark.width*scale, mark.height*scale);
    }
    y = 238;
  }
  function endPage() {
    text('הצעת מחיר בלבד  ·  ' + (pages.length + 1), 1110, 1600, 22);
    pages.push(Uint8Array.from(atob(canvas.toDataURL('image/jpeg', .91).split(',')[1]), c => c.charCodeAt(0)));
  }
  function room(height) {
    if (y + height <= 1560) return;
    endPage();
    startPage();
  }
  function lines(value) {
    context.font = '29px Arial';
    const result = [];
    for (const paragraph of String(value ?? '').split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (context.measureText(next).width > 980 && line) {
          result.push(line);
          line = word;
        } else line = next;
      }
      result.push(line);
    }
    return result;
  }
  startPage();
  for (const [heading, value] of [['', contact], ...blocks]) {
    if (!value) continue;
    if (heading) {
      room(82);
      context.fillStyle = '#e6f3f4';
      context.fillRect(58, y, 1074, 42);
      text(heading, 1106, y + 6, 27, navy, 700);
      y += 51;
    }
    for (const line of lines(value)) {
      room(40);
      text(line, 1106, y);
      y += 38;
    }
    y += 15;
  }
  endPage();
  return jpegPdf(pages);
}
