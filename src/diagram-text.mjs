export const font = 'Noto Sans CJK SC, sans-serif';
export const rasterFont = 'Noto Sans SC, Noto Sans CJK SC, sans-serif';

const chineseWords = new Intl.Segmenter('zh', { granularity: 'word' });

export function xml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  })[char]);
}

export function n(value) {
  return Number(value.toFixed(2));
}

export function textWidth(value, size, fixedWidth = false) {
  return Array.from(value).reduce((sum, char) => {
    if (/\p{Script=Han}|[\u3000-\u30ff\uff00-\uffef]/u.test(char)) return sum + size;
    if (fixedWidth) return sum + 0.62 * size;
    if ('ilmI .:,|!'.includes(char)) return sum + 0.39 * size;
    if ('MW@%O'.includes(char)) return sum + 0.91 * size;
    return sum + 0.65 * size;
  }, 0);
}

export function wrap(value, size, limit, fixedWidth = false, measure = text => textWidth(text,size,fixedWidth)) {
  if (!value) return [];
  if (/\p{Script=Han}/u.test(value)) {
    const chunks = [];
    for (const { segment } of chineseWords.segment(value.trim())) {
      if (chunks.length && /^[，。！？、；：）】》,.!?;:)]$/u.test(segment)) {
        chunks[chunks.length - 1] += segment;
      } else {
        chunks.push(segment);
      }
    }
    if (chunks.every(chunk => measure(chunk) <= limit)) {
      const lines = [];
      let line = '';
      for (const chunk of chunks) {
        if (line && measure(line + chunk.trimEnd()) > limit) {
          lines.push(line.trimEnd());
          line = '';
        }
        if (line || chunk.trim()) line += chunk;
      }
      if (line.trim()) lines.push(line.trimEnd());
      return lines;
    }
  }
  const lines = [];
  let line = '';
  for (const char of value.trim()) {
    if (line && measure(line + char) > limit) {
      const space = line.lastIndexOf(' ');
      if (space > line.length / 2 && char !== ' ') {
        lines.push(line.slice(0, space));
        line = line.slice(space + 1);
      } else {
        lines.push(line.trimEnd());
        line = '';
      }
    }
    if (line || char !== ' ') line += char;
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

function rasterLine(line, fallback) {
  const runs = [];
  for (const char of line) {
    const supplemental = fallback.has(char.codePointAt(0));
    const last = runs.at(-1);
    if (last?.supplemental === supplemental) last.text += char;
    else runs.push({ supplemental, text: char });
  }
  return runs.map(({ supplemental, text }) => supplemental
    ? `<tspan font-family="Noto Sans CJK SC">${xml(text)}</tspan>`
    : xml(text)).join('');
}

export function words(lines, x, y, style, fallback) {
  const { size, leading = size + 5, color, weight = 400, anchor = 'start', family } = style;
  return `<text x="${n(x)}" y="${n(y)}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}"${family ? ` font-family="${xml(family)}"` : ''}>${lines.map((line, index) => `<tspan x="${n(x)}" dy="${index ? leading : 0}">${fallback ? rasterLine(line, fallback) : xml(line)}</tspan>`).join('')}</text>`;
}
