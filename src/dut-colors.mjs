const palette = [
  '#2563A6', '#0B7468', '#A45112', '#7449A3', '#A03556', '#4B6D23', '#99621D',
  '#126C89', '#5E598F', '#8D3D30', '#23603E', '#5A6072',
];

function linear(channel) {
  const s = channel / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function linearRGB(color) {
  return color.slice(1).match(/../g).map(s => linear(parseInt(s, 16)));
}

export function luminance(color) {
  const [r,g,b] = linearRGB(color);
  return 0.2126*r + 0.7152*g + 0.0722*b;
}

function perceptual(color) {
  const [r, g, b] = linearRGB(color);
  const l = Math.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b);
  const m = Math.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b);
  const s = Math.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b);
  return [
    0.2104542553*l + 0.793617785*m - 0.0040720468*s,
    1.9779984951*l - 2.428592205*m + 0.4505937099*s,
    0.0259040371*l + 0.7827717662*m - 0.808675766*s
  ];
}

function stableIndex(id) {
  return [...id].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 0);
}

function* candidates(start, step, limit) {
  for (let i = 0; i < limit; i++) {
    const rgb = (start + Math.imul(i, step)) & 0xFFFFFF;
    yield `#${rgb.toString(16).toUpperCase().padStart(6, '0')}`;
  }
}

export function colorsFor(types) {
  const selected = new Map();
  const used = new Set();
  const labs = [];
  function reserve(type, color) {
    used.add(color);
    labs.push(perceptual(color));
    selected.set(type.id, color);
  }
  for (const type of types) if (type.color) reserve(type, type.color);
  const automatic = types.filter(type => !type.color).sort((a,b) => a.id < b.id ? -1 : 1);
  for (const type of automatic) {
    const index = stableIndex(type.id);
    const start = index % palette.length;
    const base = palette.slice(start).concat(palette.slice(0,start)).find(color => !used.has(color));
    if (base) {
      reserve(type, base);
      continue;
    }
    let choice;
    let distance = -1;
    for (const candidate of candidates(index, 0x3C6EF3, 384)) {
      if (used.has(candidate)) continue;
      const lab = perceptual(candidate);
      const chroma = Math.hypot(lab[1], lab[2]);
      if (lab[0] < 0.38 || lab[0] > 0.54 || chroma < 0.05 || chroma > 0.17) continue;
      let separation = Infinity;
      for (const [l,a,b] of labs) separation = Math.min(separation, Math.hypot(l-lab[0], a-lab[1], b-lab[2]));
      if (separation > distance) {
        choice = candidate;
        distance = separation;
      }
    }
    choice ??= [...candidates(index, 0x3C6EF3, 1024)].find(color => !used.has(color) && luminance(color) <= 0.22);
    if (!choice) {
      for (let value = 0; value <= 0xFFFFFF; value++) {
        const color = `#${value.toString(16).toUpperCase().padStart(6, '0')}`;
        if (!used.has(color)) {
          choice = color;
          break;
        }
      }
    }
    if (!choice) throw new Error('More total bus types than available sRGB colors');
    reserve(type, choice);
  }
  return selected;
}
