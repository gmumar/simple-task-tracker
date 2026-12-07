// Minimal Markdown -> HTML for the subset the exports produce, so a copy pastes
// into Word or a wiki as formatted text. Headings, bullets, bold, italics, links, quotes.

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function inline(s) {
  let out = esc(s);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => (/^(https?:|mailto:|\/)/i.test(u) ? `<a href="${u}">${t}</a>` : t));
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return out;
}

export function markdownToHtml(md) {
  const lines = String(md || '').split('\n');
  const html = [];
  let list = 0; // current nesting depth
  const closeLists = (to = 0) => {
    while (list > to) {
      html.push('</ul>');
      list--;
    }
  };
  let para = [];
  const flushPara = () => {
    if (para.length) html.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    const li = /^(\s*)[-*]\s+(.*)$/.exec(line);
    const q = /^>\s?(.*)$/.exec(line);
    if (h) {
      flushPara();
      closeLists();
      html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    } else if (li) {
      flushPara();
      const depth = Math.floor(li[1].length / 2) + 1;
      while (list < depth) {
        html.push('<ul>');
        list++;
      }
      closeLists(depth);
      html.push(`<li>${inline(li[2])}</li>`);
    } else if (q) {
      flushPara();
      closeLists();
      html.push(`<blockquote>${inline(q[1])}</blockquote>`);
    } else if (!line.trim()) {
      flushPara();
      closeLists();
    } else {
      closeLists();
      para.push(line.trim());
    }
  }
  flushPara();
  closeLists();
  return html.join('\n');
}
