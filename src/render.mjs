import ELK from 'elkjs/lib/elk.bundled.js';

const font = 'Noto Sans CJK SC, sans-serif';
const palettes = {
  light: {
    text: '#172D42', muted: '#425A70', rule: '#D3DDE6', line: '#245B86', retry: '#8A4B13', error: '#9A3541',
    start: ['#EAF6F3', '#397C70', '#176459'],
    action: ['#EDF5FB', '#527CA1', '#245B86'],
    decision: ['#FFF1D8', '#9B773D', '#6F451B'],
    success: ['#EAF6F3', '#397C70', '#176459'],
    failure: ['#FBEFF1', '#A65A65', '#9A3541']
  },
  mono: {
    text: '#202020', muted: '#484848', rule: '#D7D7D7', line: '#303030', retry: '#515151', error: '#202020',
    start: ['#FFFFFF', '#515151', '#202020'],
    action: ['#FFFFFF', '#515151', '#202020'],
    decision: ['#F1F1F1', '#515151', '#202020'],
    success: ['#F5F5F5', '#515151', '#202020'],
    failure: ['#FFFFFF', '#303030', '#202020']
  }
};

const roles = {
  normal: ['line', '', ''],
  retry: ['retry', '6 4', 'Wait / retry'],
  error: ['error', '2 3', 'Error']
};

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

function words(lines, x, y, style) {
  const { size, leading = size + 5, color, weight = 400, anchor = 'start' } = style;
  return `<text x="${n(x)}" y="${n(y)}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${lines.map((line, index) => `<tspan x="${n(x)}" dy="${index ? leading : 0}">${xml(line)}</tspan>`).join('')}</text>`;
}

function measure(node) {
  const decision = node.type === 'decision';
  const primary = wrap(node.label, 16, decision ? 139 : 204);
  const secondary = wrap(node.detail, 14, decision ? 120 : 192);
  const longest = Math.max(...primary.map(line => textWidth(line, 16)), ...secondary.map(line => textWidth(line, 14)));
  const inkHeight = primary.length * 21 + secondary.length * 18;
  return {
    primary, secondary, inkHeight,
    width: Math.ceil(Math.max(decision ? 174 : 166, longest * (decision ? 1.55 : 1) + 34)),
    height: Math.max(decision ? 84 : 53, decision ? 48 + inkHeight * 1.45 : inkHeight + 23)
  };
}

function shape(node, positioned, palette) {
  const type = node.type;
  const [fill, stroke, ink] = palette[type === 'error' ? 'failure' : type];
  const { width, height, inkHeight, primary, secondary } = positioned;
  const shape = type === 'decision'
    ? `<polygon points="${width / 2},0 ${width},${height / 2} ${width / 2},${height} 0,${height / 2}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`
    : `<rect width="${width}" height="${height}" rx="${type === 'action' ? 8 : Math.min(height / 2, 23)}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;
  const y = (height - inkHeight) / 2 + 16;
  return `<g data-node="${xml(node.id)}" data-type="${type}" transform="translate(${n(positioned.x)} ${n(positioned.y)})">${shape}${words(primary, width / 2, y, { size: 16, color: ink, weight: 700, anchor: 'middle' })}${secondary.length ? words(secondary, width / 2, y + 21 * primary.length, { size: 14, color: palette.muted, anchor: 'middle' }) : ''}</g>`;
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

function layoutInput(config, dimensions) {
  const labelSizes = new Map();
  return {
    id: 'flow',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': config.direction === 'right' ? 'RIGHT' : 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '36',
      'elk.spacing.edgeLabel': '8',
      'elk.layered.spacing.nodeNodeBetweenLayers': '43',
      'elk.layered.spacing.edgeNodeBetweenLayers': '19',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '16',
      'elk.layered.cycleBreaking.strategy': 'GREEDY',
      'elk.padding': '[top=12,left=16,bottom=13,right=16]'
    },
    children: config.nodes.map(node => {
      const { width, height } = dimensions.get(node.id);
      return { id: node.id, width, height };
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
      return {
        id, sources: [edge.returnRoute ? edge.to : edge.from], targets: [edge.returnRoute ? edge.from : edge.to],
        labels, layoutOptions: { 'elk.edgeLabels.placement': 'CENTER' }
      };
    }),
    labelSizes
  };
}

function drawEdge(semantic, actual, nodes, palette) {
  if (!actual.sections?.length) throw new Error(`Could not lay out ${semantic.from} → ${semantic.to}`);
  const { from, to, returnRoute } = semantic;
  const type = semantic.type ?? 'normal';
  const [key, dash] = roles[type];
  const stroke = palette[key];
  const paths = actual.sections.map(section => {
    const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
    if (returnRoute) points.reverse();
    const first = returnRoute ? section.outgoingSections : section.incomingSections;
    const last = returnRoute ? section.incomingSections : section.outgoingSections;
    if (!first?.length && nodes.get(from).type === 'decision') points[0] = onDiamond(points[0], nodes.get(from));
    if (!last?.length && nodes.get(to).type === 'decision') points[points.length - 1] = onDiamond(points.at(-1), nodes.get(to));
    const d = points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
    return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="2"${dash ? ` stroke-dasharray="${dash}"` : ''}${last?.length ? '' : ` marker-end="url(#arrow-${type})"`}/>`;
  });
  return `<g data-edge="${actual.id}" data-from="${xml(from)}" data-to="${xml(to)}" data-type="${type}">${paths.join('')}</g>`;
}

export async function renderFlow(config) {
  const palette = palettes[config.theme ?? 'light'];
  const dimensions = new Map(config.nodes.map(node => [node.id, measure(node)]));
  const { labelSizes, ...input } = layoutInput(config, dimensions);
  const layout = await new ELK().layout(input);
  const nodesById = new Map(config.nodes.map(node => [node.id, node]));
  const nodes = new Map(layout.children.map(node => [node.id, {
    ...nodesById.get(node.id), ...dimensions.get(node.id), ...node
  }]));
  const markers = new Set(config.edges.map(edge => edge.type ?? 'normal'));
  const defs = [...markers].map(type =>
    `<marker id="arrow-${type}" viewBox="0 0 10 8" refX="9" refY="4" markerWidth="9" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 4L0 8Z" fill="${palette[roles[type][0]]}"/></marker>`
  );
  const edges = layout.edges.map(edge => drawEdge(config.edges[Number(edge.id.slice(5))], edge, nodes, palette));
  const labels = layout.edges.flatMap(edge => (edge.labels ?? []).map(label =>
    `<g data-edge-label="${edge.id}"><rect x="${n(label.x)}" y="${n(label.y)}" width="${label.width}" height="${label.height}" rx="5" fill="#FFFFFF" stroke="${palette.rule}"/>${words(labelSizes.get(label.id), label.x + label.width / 2, label.y + 16, { size: 14, color: palette.text, anchor: 'middle' })}</g>`
  ));
  const content = [edges, [...nodes.values()].map(node => shape(node, node, palette)), labels].flat().join('\n');
  const title = wrap(config.title, 26, 625);
  const subtitle = wrap(config.subtitle, 14, 623);
  const headerBottom = 30 + title.length * 31 + subtitle.length * 19;
  const width = Math.ceil(Math.max(440, layout.width + 50, ...title.map(line => textWidth(line, 26) + 71),
    ...subtitle.map(line => textWidth(line, 14) + 71)));
  const height = Math.ceil(headerBottom + layout.height + 37 + ([...markers].some(type => type !== 'normal') ? 36 : 0));
  const legend = [...markers].filter(type => type !== 'normal').map((type, index) => {
    const [key, dash, label] = roles[type];
    const x = 29 + index * 145;
    const y = height - 28;
    return `<path d="M${x} ${y - 4}h24" fill="none" stroke="${palette[key]}" stroke-width="2" stroke-dasharray="${dash}"/>${words([label], x + 33, y, { size: 14, color: palette.muted })}`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${font}" role="img" aria-labelledby="figure-title figure-desc">
<title id="figure-title">${xml(config.title)}</title><desc id="figure-desc">${xml(config.subtitle ?? config.title)}</desc>
<rect width="100%" height="100%" fill="white"/>
<defs>${defs.join('')}</defs>
${words(title, 28, 42, { size: 26, color: palette.text, weight: 700 })}
${subtitle.length ? words(subtitle, 29, 42 + title.length * 31 - 5, { size: 14, color: palette.muted }) : ''}
<path d="M28 ${headerBottom + 1}H${width - 28}" stroke="${palette.rule}"/>
<g data-plot="flow" transform="translate(${n((width - layout.width) / 2)} ${headerBottom + 12})">${content}</g>
${legend}
</svg>\n`;
}
