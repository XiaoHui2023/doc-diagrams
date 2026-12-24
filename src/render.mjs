import ELK from 'elkjs/lib/elk.bundled.js';

const font = 'Noto Sans CJK SC, sans-serif';
const rasterFont = 'Noto Sans SC, Noto Sans CJK SC, sans-serif';
const ink = '#000000';
const margin = 12;
const chineseWords = new Intl.Segmenter('zh', { granularity: 'word' });

function xml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  })[char]);
}

function n(value) {
  return Number(value.toFixed(2));
}

function textWidth(value, size) {
  return Array.from(value).reduce((sum, char) => {
    if (/\p{Script=Han}|[\u3000-\u30ff\uff00-\uffef]/u.test(char)) return sum + size;
    if ('ilmI .:,|!'.includes(char)) return sum + 0.39 * size;
    if ('MW@%O'.includes(char)) return sum + 0.91 * size;
    return sum + 0.65 * size;
  }, 0);
}

function wrap(value, size, limit) {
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
    if (chunks.every(chunk => textWidth(chunk, size) <= limit)) {
      const lines = [];
      let line = '';
      for (const chunk of chunks) {
        if (line && textWidth(line + chunk.trimEnd(), size) > limit) {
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
    if (line && textWidth(line + char, size) > limit) {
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

function words(lines, x, y, style, fallback) {
  const { size, leading = size + 5, color, weight = 400, anchor = 'start' } = style;
  return `<text x="${n(x)}" y="${n(y)}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${lines.map((line, index) => `<tspan x="${n(x)}" dy="${index ? leading : 0}">${fallback ? rasterLine(line, fallback) : xml(line)}</tspan>`).join('')}</text>`;
}

function measure(node, compact = false) {
  const decision = node.type === 'decision';
  const primary = wrap(node.label, 16, compact ? (decision ? 112 : 128) : (decision ? 139 : 204));
  const secondary = wrap(node.detail, 14, compact ? (decision ? 105 : 126) : (decision ? 120 : 192));
  const longest = Math.max(...primary.map(line => textWidth(line, 16)), ...secondary.map(line => textWidth(line, 14)));
  const inkHeight = primary.length * 21 + secondary.length * 18;
  return {
    primary, secondary, inkHeight,
    width: Math.ceil(Math.max(compact ? (decision ? 138 : 114) : (decision ? 174 : 166),
      longest * (decision ? 1.55 : 1) + (compact ? 24 : 34))),
    height: Math.max(decision ? 84 : 53, decision ? 48 + inkHeight * 1.45 : inkHeight + 23)
  };
}

function shape(node, positioned, fallback) {
  const type = node.type;
  const { width, height, inkHeight, primary, secondary } = positioned;
  const shape = type === 'decision'
    ? `<polygon points="${width / 2},0 ${width},${height / 2} ${width / 2},${height} 0,${height / 2}" fill="none" stroke="${ink}" stroke-width="1.5"/>`
    : `<rect width="${width}" height="${height}" rx="${type === 'action' ? 8 : Math.min(height / 2, 23)}" fill="none" stroke="${ink}" stroke-width="1.5"/>`;
  const y = (height - inkHeight) / 2 + 16;
  return `<g data-node="${xml(node.id)}" data-type="${type}" transform="translate(${n(positioned.x)} ${n(positioned.y)})">${shape}${words(primary, width / 2, y, { size: 16, color: ink, weight: 700, anchor: 'middle' }, fallback)}${secondary.length ? words(secondary, width / 2, y + 21 * primary.length, { size: 14, color: ink, anchor: 'middle' }, fallback) : ''}</g>`;
}

function onDiamond(point, rect) {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const dx = point.x - cx;
  const dy = point.y - cy;
  const hw = rect.width / 2;
  const hh = rect.height / 2;
  if (Math.abs(dx / hw) >= Math.abs(dy / hh)) {
    return { x: cx + Math.sign(dx) * hw * Math.max(0, 1 - Math.abs(dy / hh)), y: point.y };
  }
  return { x: point.x, y: cy + Math.sign(dy) * hh * Math.max(0, 1 - Math.abs(dx / hw)) };
}

const portSide = { north: 'NORTH', east: 'EAST', south: 'SOUTH', west: 'WEST' };

function fixedPort(node, side, width, height) {
  const x = { north: width / 2, east: width, south: width / 2, west: 0 }[side];
  const y = { north: 0, east: height / 2, south: height, west: height / 2 }[side];
  return {
    id: node + ':' + side, width: 0, height: 0, x, y,
    layoutOptions: { 'elk.port.side': portSide[side] }
  };
}

function layoutInput(config, dimensions, direction, feedback, placement = {}) {
  const used = new Map(config.nodes.map(({ id }) => [id, new Set()]));
  for (const edge of config.edges) {
    if (edge.fromAnchor) used.get(edge.from).add(edge.fromAnchor);
    if (edge.toAnchor) used.get(edge.to).add(edge.toAnchor);
  }
  const labelSizes = new Map();
  return {
    id: 'flow',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction.toUpperCase(),
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '36',
      'elk.spacing.edgeLabel': '8',
      'elk.layered.spacing.nodeNodeBetweenLayers': '43',
      'elk.layered.spacing.edgeNodeBetweenLayers': '19',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
      'elk.layered.cycleBreaking.strategy': 'GREEDY',
      ...(feedback ? { 'elk.layered.feedbackEdges': 'true' } : {}),
      'elk.padding': '[top=12,left=16,bottom=13,right=16]',
      ...placement
    },
    children: config.nodes.map(node => {
      const { width, height } = dimensions.get(node.id);
      const ports = [...used.get(node.id)].map(side => fixedPort(node.id, side, width, height));
      return {
        id: node.id, width, height,
        ...(ports.length ? { ports, layoutOptions: { 'elk.portConstraints': 'FIXED_POS' } } : {})
      };
    }),
    edges: config.edges.map((edge, index) => {
      const id = `edge-${index}`;
      const lines = wrap(edge.label, 14, 161);
      const labels = lines.length ? [{
        id: `label-${index}`,
        text: lines.join(' '),
        width: Math.ceil(Math.max(...lines.map(line => textWidth(line, 14))) + 14),
        height: lines.length * 18 + 5
      }] : [];
      if (labels.length) labelSizes.set(labels[0].id, lines);
      const from = edge.fromAnchor ? edge.from + ':' + edge.fromAnchor : edge.from;
      const to = edge.toAnchor ? edge.to + ':' + edge.toAnchor : edge.to;
      const reverse = edge.returnRoute && !feedback;
      return {
        id, sources: [reverse ? to : from], targets: [reverse ? from : to],
        labels, layoutOptions: {
          'elk.edgeLabels.placement': 'CENTER',
          ...(feedback && !edge.returnRoute ? { 'elk.layered.priority.direction': '1' } : {})
        }
      };
    }),
    labelSizes
  };
}

function sectionPoints(section) {
  return [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
}

function between(value, a, b, clearance = 0) {
  return value >= Math.min(a, b) + clearance && value <= Math.max(a, b) - clearance;
}

function axisSegments(edge) {
  return (edge.sections ?? []).flatMap(section => {
    const points = sectionPoints(section);
    return points.slice(1).map((point, index) => [points[index], point])
      .filter(([a, b]) => a.x !== b.x || a.y !== b.y);
  });
}

function crossings(a, b) {
  const found = new Set();
  const endpoints = [a.segments[0]?.[0], a.segments.at(-1)?.[1],
    b.segments[0]?.[0], b.segments.at(-1)?.[1]];
  for (const [p, q] of a.segments) {
    for (const [r, s] of b.segments) {
      const vertical = p.x === q.x;
      if (vertical === (r.x === s.x)) continue;
      const [v, w, h, j] = vertical ? [p, q, r, s] : [r, s, p, q];
      if (!between(v.x, h.x, j.x) || !between(h.y, v.y, w.y)) continue;
      if (endpoints.some(point => point?.x === v.x && point?.y === h.y)) continue;
      found.add(v.x + ',' + h.y);
    }
  }
  return found.size;
}

function throughBox(segments, { x, y, width, height }) {
  const inset = 2;
  return segments.some(([p, q]) => p.x === q.x
    ? between(p.x, x, x + width, inset) && Math.max(p.y, q.y) > y + inset && Math.min(p.y, q.y) < y + height - inset
    : between(p.y, y, y + height, inset) && Math.max(p.x, q.x) > x + inset && Math.min(p.x, q.x) < x + width - inset);
}

function overlap(a, b) {
  return Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 2
    && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 2;
}

function layoutQuality(layout, config, direction) {
  const nodes = new Map(layout.children.map(node => [node.id, node]));
  const routes = layout.edges.map(edge => ({
    segments: axisSegments(edge),
    semantic: config.edges[Number(edge.id.slice(5))],
  }));
  const labels = layout.edges.flatMap(edge => edge.labels ?? []);
  let totalCrossings = 0;
  let returnCrossings = 0;
  let nodeObstructions = 0;
  let labelObstructions = labels.reduce((count, label, index) => count
    + labels.slice(index + 1).filter(other => overlap(label, other)).length
    + layout.children.filter(node => overlap(label, node)).length, 0);
  let backwards = 0;
  const axis = direction === 'right' ? 'x' : 'y';
  for (const [i, a] of routes.entries()) {
    const { from, to, returnRoute } = a.semantic;
    for (const b of routes.slice(i + 1)) {
      const count = crossings(a, b);
      totalCrossings += count;
      if (Boolean(returnRoute) !== Boolean(b.semantic.returnRoute)) returnCrossings += count;
    }
    for (const [id, node] of nodes) {
      if (id !== from && id !== to && throughBox(a.segments, node)) nodeObstructions++;
    }
    for (const label of labels) {
      if (throughBox(a.segments, label)) labelObstructions++;
    }
    if (!returnRoute && nodes.get(to)[axis] < nodes.get(from)[axis]) backwards++;
  }
  return { totalCrossings, returnCrossings, nodeObstructions, labelObstructions, backwards };
}

function better(candidate, reference) {
  const best = row => {
    const q = row.quality;
    return [
      q.nodeObstructions, q.labelObstructions, q.backwards, q.totalCrossings, q.returnCrossings,
      Math.max(0, row.layout.width + 2 * margin - 840), row.layout.width * row.layout.height
    ];
  };
  const a = best(candidate);
  const b = best(reference);
  const differing = a.findIndex((value, index) => value !== b[index]);
  return differing >= 0 && a[differing] < b[differing];
}

async function chooseLayout(config) {
  const elk = new ELK();
  const requested = config.direction ?? (config.nodes.length >= 10 ? 'auto' : 'down');
  const directions = requested === 'auto' ? ['down', 'right'] : [requested];
  const hasReturn = config.edges.some(edge => edge.returnRoute);
  const profiles = [{ compact: false, placement: {} }];
  if (config.nodes.length >= 10) {
    const simplex = { 'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX' };
    profiles.push({ compact: false, placement: simplex }, {
      compact: true,
      placement: {
        ...simplex,
        'elk.spacing.nodeNode': '22',
        'elk.layered.spacing.edgeEdgeBetweenLayers': '14',
        'elk.layered.spacing.edgeNodeBetweenLayers': '15'
      }
    });
  }
  async function run(direction, feedback, placement, dimensions) {
    const { labelSizes, ...input } = layoutInput(config, dimensions, direction, feedback, placement);
    const layout = await elk.layout(input);
    return { layout, labelSizes, feedback, direction, dimensions, quality: layoutQuality(layout, config, direction) };
  }
  let chosen;
  for (const { compact, placement } of profiles) {
    const dimensions = new Map(config.nodes.map(node => [node.id, measure(node, compact)]));
    for (const direction of directions) {
      let candidate = await run(direction, false, placement, dimensions);
      if (hasReturn && candidate.quality.returnCrossings > 0) {
        const outside = await run(direction, true, placement, dimensions);
        if (outside.quality.returnCrossings < candidate.quality.returnCrossings
            && outside.quality.totalCrossings <= candidate.quality.totalCrossings
            && outside.quality.nodeObstructions <= candidate.quality.nodeObstructions
            && outside.quality.labelObstructions <= candidate.quality.labelObstructions
            && outside.quality.backwards <= candidate.quality.backwards) candidate = outside;
      }
      if (!chosen || better(candidate, chosen)) chosen = candidate;
    }
  }
  return chosen;
}

function drawEdge(semantic, actual, nodes, feedback) {
  if (!actual.sections?.length) throw new Error(`Could not lay out ${semantic.from} → ${semantic.to}`);
  const { from, to } = semantic;
  const reverse = semantic.returnRoute && !feedback;
  const type = semantic.type ?? 'normal';
  const paths = actual.sections.map(section => {
    const points = sectionPoints(section);
    if (reverse) points.reverse();
    const first = reverse ? section.outgoingSections : section.incomingSections;
    const last = reverse ? section.incomingSections : section.outgoingSections;
    if (!first?.length && nodes.get(from).type === 'decision' && !semantic.fromAnchor) points[0] = onDiamond(points[0], nodes.get(from));
    if (!last?.length && nodes.get(to).type === 'decision' && !semantic.toAnchor) points[points.length - 1] = onDiamond(points.at(-1), nodes.get(to));
    const d = points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
    return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="2"${last?.length ? '' : ' marker-end="url(#arrow)"'}/>`;
  });
  return `<g data-edge="${actual.id}" data-from="${xml(from)}" data-to="${xml(to)}" data-type="${type}">${paths.join('')}</g>`;
}

export async function renderFlow(config, fallback) {
  const { layout, labelSizes, feedback, direction, dimensions } = await chooseLayout(config);
  const nodesById = new Map(config.nodes.map(node => [node.id, node]));
  const nodes = new Map(layout.children.map(node => [node.id, {
    ...nodesById.get(node.id), ...dimensions.get(node.id), ...node
  }]));
  const arrow = `<marker id="arrow" viewBox="0 0 10 8" refX="9" refY="4" markerWidth="9" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 4L0 8Z" fill="${ink}"/></marker>`;
  const edges = layout.edges.map(edge => drawEdge(config.edges[Number(edge.id.slice(5))], edge, nodes, feedback));
  const width = Math.ceil(layout.width + margin * 2);
  const height = Math.ceil(layout.height + margin * 2);
  const title = config.title ?? 'Flowchart';
  function svg(family, supplemental) {
    const labels = layout.edges.flatMap(edge => (edge.labels ?? []).map(label =>
      `<g data-edge-label="${edge.id}">${words(labelSizes.get(label.id), label.x + label.width / 2, label.y + 16, { size: 14, color: ink, anchor: 'middle' }, supplemental)}</g>`
    ));
    const content = [edges, [...nodes.values()].map(node => shape(node, node, supplemental)), labels].flat().join('\n');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${family}" role="img" aria-labelledby="figure-title figure-desc">
<title id="figure-title">${xml(title)}</title><desc id="figure-desc">${xml(config.subtitle ?? title)}</desc>
<defs>${arrow}</defs>
<g data-plot="flow" data-direction="${direction}" transform="translate(${margin} ${margin})">${content}</g>
</svg>\n`;
  }
  return { svg: svg(font), raster: fallback ? svg(rasterFont, fallback) : undefined };
}
