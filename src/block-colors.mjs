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

export function contrastRatio(a,b) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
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

function mix(value) {
  value = Math.imul(value ^ (value >>> 16), 0x7FEB352D);
  value = Math.imul(value ^ (value >>> 15), 0x846CA68B);
  return (value ^ (value >>> 16)) >>> 0;
}

function stableIndex(id, seed) {
  return mix([...id].reduce((sum, char) => Math.imul(sum,31) + char.charCodeAt(0),seed));
}

const hex = value => `#${value.toString(16).toUpperCase().padStart(6,'0')}`;

function candidatePool(lightInk = false) {
  const colors = new Set(palette);
  const steps = Array.from({length: 17}, (_,i) => Math.min(16*i,255));
  for (const r of steps) for (const g of steps) for (const b of steps) {
    colors.add(hex((r << 16) | (g << 8) | b));
  }
  return [...colors].flatMap(color => {
    const lab = perceptual(color);
    const chroma = Math.hypot(lab[1],lab[2]);
    const brightness = lightInk ? lab[0] >= 0.65 && lab[0] <= 0.95
      : lab[0] >= 0.37 && lab[0] <= 0.63 && luminance(color) <= 0.22;
    if (!brightness || chroma < 0.045 || chroma > 0.215) {
      return [];
    }
    return [{color,lab}];
  });
}

const pools = new Map();
const distance = (a,b) => (a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2;

function spread(pool, count, fixed, seed) {
  const closest = new Float64Array(pool.length).fill(Infinity);
  const chosen = [];
  const update = lab => {
    for (const [i,candidate] of pool.entries()) closest[i] = Math.min(closest[i],distance(lab,candidate.lab));
  };
  for (const lab of fixed) update(lab);
  let score = Infinity;
  for (let step = 0; step < count; step++) {
    let index = seed % pool.length;
    for (let i = 0; i < closest.length; i++) {
      if (closest[i] > closest[index]) index = i;
    }
    score = Math.min(score, closest[index]);
    chosen.push(pool[index].color);
    update(pool[index].lab);
    closest[index] = -1;
  }
  return {score,chosen};
}

export function colorsFor(types, seed = 8206, surfaces = [], preferred = []) {
  const selected = new Map(types.filter(type => type.color).map(type => [type.id,type.color]));
  const automatic = types.filter(type => !type.color).sort((a,b) => (
    stableIndex(a.id,seed) - stableIndex(b.id,seed) || a.id.localeCompare(b.id,'en')
  ));
  if (!automatic.length) return selected;
  const used = new Set(selected.values());
  const fixed = [...used].map(perceptual);
  const adequate = color => surfaces.every(surface => contrastRatio(color,surface) >= 3);
  const lightInk = surfaces.some(surface => luminance(surface) < 0.2);
  if (!pools.has(lightInk)) pools.set(lightInk,candidatePool(lightInk));
  const curated = preferred.filter(color => !used.has(color) && adequate(color)).map(color => ({color,lab:perceptual(color)}));
  const curatedColors = new Set(curated.map(candidate => candidate.color));
  const pool = curated.length >= automatic.length ? curated : curated.concat(
    pools.get(lightInk).filter(candidate => !used.has(candidate.color) && !curatedColors.has(candidate.color) && adequate(candidate.color))
  );
  const count = Math.min(automatic.length,pool.length);
  const attempts = fixed.length || count > 32 ? 1 : 12;
  let best = {score: -1, chosen: []};
  for (let i = 0; i < attempts; i++) {
    const trial = spread(pool,count,fixed,mix(seed+i+1));
    if (trial.score > best.score) best = trial;
  }
  let cursor = 0;
  for (const [index,type] of automatic.entries()) {
    let choice = best.chosen[index];
    if (!choice) {
      while (cursor <= 0xFFFFFF) {
        const color = hex((mix(seed) + Math.imul(cursor++,0x3C6EF3)) & 0xFFFFFF);
        if (!used.has(color) && adequate(color) && (surfaces.length || luminance(color) <= 0.22)) {
          choice = color;
          break;
        }
      }
    }
    if (!choice) throw new Error('More total bus types than available contrasting sRGB colors');
    used.add(choice);
    selected.set(type.id,choice);
  }
  return selected;
}
