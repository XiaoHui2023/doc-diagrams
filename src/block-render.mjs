import { n, xml, words } from './diagram-text.mjs';
import { colorsFor } from './block-colors.mjs';
import { layoutBlock } from './block-layout.mjs';
import { placeBlockLabels } from './block-labels.mjs';

const point = (origin, p) => ({ x: origin.x + p.x, y: origin.y + p.y });
const same = (a,b) => Math.abs(a.x-b.x) < 0.001 && Math.abs(a.y-b.y) < 0.001;
const segments = points => points.slice(1).map((end,i) => [points[i],end]);
const between = (v,a,b) => Math.min(a,b) + 0.001 < v && v < Math.max(a,b) - 0.001;

function crossing(a,b) {
  const vertical = line => Math.abs(line[0].x-line[1].x) < 0.001;
  if (vertical(a) === vertical(b)) return;
  const [upright, flat] = vertical(a) ? [a,b] : [b,a];
  const { x } = upright[0];
  const { y } = flat[0];
  if (between(x, flat[0].x, flat[1].x) && between(y, upright[0].y, upright[1].y)) return { x,y };
}

function crossingGaps(lines) {
  const gaps = lines.map(() => []);
  for (const [i,a] of lines.entries()) {
    for (let j = i+1; j < lines.length; j++) {
      const b = lines[j];
      if (a.edge.id === b.edge.id) continue;
      const low = b.edge.role === 'main' && a.edge.role !== 'main' ? i : j;
      for (const s of a.segments) {
        for (const t of b.segments) {
          const p = crossing(s,t);
          if (p && !gaps[low].some(existing => same(existing,p))) gaps[low].push(p);
        }
      }
    }
  }
  return gaps;
}

function sharedPrefix(a,b) {
  if (!same(a[0],b[0])) return;
  const direction = (p,q) => [Math.sign(n(q.x-p.x)), Math.sign(n(q.y-p.y))].join(',');
  const length = (p,q) => Math.abs(p.x-q.x) + Math.abs(p.y-q.y);
  let at = a[0];
  let i = 1;
  let j = 1;
  while (i < a.length && j < b.length) {
    if (same(at,a[i])) { i++; continue; }
    if (same(at,b[j])) { j++; continue; }
    if (direction(at,a[i]) !== direction(at,b[j])) return same(at,a[0]) ? undefined : at;
    at = length(at,a[i]) <= length(at,b[j]) ? a[i] : b[j];
  }
}

function junctions(lines) {
  const ports = new Map();
  for (const line of lines) {
    for (const [key, owns, points] of [
      ['from', line.source, line.points], ['to', line.target, line.points.toReversed()]
    ]) {
      const end = line.edge[key];
      if (!owns || !end.port) continue;
      const id = JSON.stringify([line.edge.type, end.id, key]);
      if (!ports.has(id)) ports.set(id, []);
      ports.get(id).push({ line, points });
    }
  }
  const found = [];
  for (const paths of ports.values()) {
    for (const [i,a] of paths.entries()) {
      for (const b of paths.slice(i+1)) {
        const p = sharedPrefix(a.points,b.points);
        if (p && !found.some(item => same(item.p,p) && item.type === a.line.edge.type)) {
          found.push({ p, type: a.line.edge.type });
        }
      }
    }
  }
  return found;
}

function printBadges(lines, codes) {
  const badges = [];
  const length = ([a,b]) => Math.abs(a.x-b.x) + Math.abs(a.y-b.y);
  const sourceLines = lines.filter(line => line.source);
  sourceLines.sort((a,b) => Math.max(...a.segments.map(length)) - Math.max(...b.segments.map(length)));
  for (const line of sourceLines) {
    const code = codes.get(line.edge.type);
    const radius = String(code).length * 2.5 + 4.5;
    const ordered = [...line.segments].sort((a,b) => length(b)-length(a));
    let best;
    let cost = Infinity;
    for (const segment of ordered) {
      const [a,b] = segment;
      for (const fraction of [0.5,0.35,0.65,0.21,0.79]) {
        const p = { x: a.x+(b.x-a.x)*fraction, y: a.y+(b.y-a.y)*fraction };
        const room = length(segment)*Math.min(fraction,1-fraction);
        const close = badges.filter(item => Math.hypot(item.x-p.x,item.y-p.y) < item.radius+radius+2).length;
        let crowded = 0;
        for (const other of lines) {
          if (other === line || other.edge.type === line.edge.type) continue;
          for (const [start,end] of other.segments) {
            const x = Math.max(Math.min(start.x,end.x), Math.min(p.x,Math.max(start.x,end.x)));
            const y = Math.max(Math.min(start.y,end.y), Math.min(p.y,Math.max(start.y,end.y)));
            if (Math.hypot(p.x-x,p.y-y) < radius+1) crowded++;
          }
        }
        const score = close*100 + crowded*15 + Math.max(0,radius+2-room)*2 + Math.abs(0.5-fraction);
        if (score < cost) {
          best = { ...p, code, radius };
          cost = score;
        }
      }
      if (cost === 0) break;
    }
    badges.push(best);
  }
  return badges;
}

function diagramGeometry(layout) {
  const origin = new Map();
  const nodes = [];
  const edges = [];
  function visit(node, parent) {
    const at = point(parent, { x: node.x ?? 0, y: node.y ?? 0 });
    origin.set(node.id, at);
    const heading = layout.headings.get(node.id);
    if (heading) nodes.push({ node, at, ...heading });
    for (const edge of node.edges ?? []) edges.push({ edge, parent: node.id });
    for (const child of node.children ?? []) visit(child, at);
  }
  visit(layout.graph, { x: 0, y: 0 });
  const lines = [];
  for (const item of edges) {
    const { edge, parent } = item;
    const at = origin.get(edge.container ?? parent);
    const semantic = layout.connections.get(edge.id);
    if (!edge.sections?.length) throw new Error(`Block diagram layout returned no route for "${semantic.id}"`);
    for (const section of edge.sections) {
      const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(p => point(at,p));
      const parts = segments(points);
      if (parts.some(([a,b]) => Math.abs(a.x-b.x) >= 0.001 && Math.abs(a.y-b.y) >= 0.001)) {
        throw new Error(`Block diagram layout returned a non-orthogonal route for "${semantic.id}"`);
      }
      const source = section.incomingShape === semantic.from.id || edge.sections.length === 1;
      const target = section.outgoingShape === semantic.to.id || edge.sections.length === 1;
      lines.push({ edge: semantic, points, segments: parts, source, target });
    }
  }
  return { nodes, lines };
}

function legendLayout(types, width, style) {
  const {margin} = style.layout;
  const right = width - margin;
  let x = margin;
  const size = style.legendText.size;
  let y = margin + size;
  let rowHeight = 0;
  let rowCount = 0;
  const entries = [];
  for (const [index,type] of types.entries()) {
    const code = index + 1;
    const lines = style.wrap(style.numberedPrint ? `${code}  ${type.name}` : type.name,size,Math.max(120,Math.min(220,width-80)));
    const space = Math.ceil(Math.max(...lines.map(line => style.measure(line,size))) + style.legendSwatchWidth + 29);
    if (x > margin && (x + space > right || rowCount === style.legendColumns)) {
      x = margin;
      y += rowHeight + 9;
      rowHeight = 0;
      rowCount = 0;
    }
    entries.push({ ...type, code, x, y, lines });
    rowHeight = Math.max(rowHeight, lines.length * (size+4));
    rowCount++;
    x += space;
  }
  return { entries, height: types.length ? y + rowHeight + 10 : margin };
}

function boundaryMarker(setting, x, y, style) {
  const radius = style.boundaryMarkerSize/2;
  const paint = `fill="${style.moduleFill}" stroke="${style.systemBorderColor}" stroke-width="1.5"`;
  switch (setting.shape) {
    case 'circle':
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${radius}" ${paint}/>`;
    case 'diamond':
    case 'polygon': {
      const points = setting.points ?? [[0,-1],[1,0],[0,1],[-1,0]];
      const coordinates = points.map(([dx,dy]) => `${n(x+radius*dx)},${n(y+radius*dy)}`).join(' ');
      return `<polygon points="${coordinates}" stroke-linejoin="round" ${paint}/>`;
    }
    default:
      return `<rect x="${n(x-radius)}" y="${n(y-radius)}" width="${style.boundaryMarkerSize}" height="${style.boundaryMarkerSize}" rx="1" ${paint}/>`;
  }
}

function groupHeadingX(at, node, text, size, rowHeight, routes, style) {
  const preferred = at.x + style.layout.groupPadding - 4;
  const width = Math.max(...text.map(line => style.measure(line,size)));
  const top = at.y + 5;
  const bottom = at.y + 12 + size + (text.length-1)*rowHeight;
  const clearance = style.lineWidth/2 + 3;
  const spans = routes.flatMap(route => route.segments)
    .filter(([a,b]) => Math.min(a.y,b.y) < bottom && Math.max(a.y,b.y) > top)
    .map(([a,b]) => [Math.min(a.x,b.x)-clearance,Math.max(a.x,b.x)+clearance]);
  if (spans.every(([left,right]) => preferred+width <= left || preferred >= right)) return preferred;
  const minimum = at.x + 8;
  const maximum = at.x + node.width - 8 - width;
  spans.sort(([a],[b]) => a-b);
  let x = minimum;
  for (const [left,right] of spans) {
    if (x+width <= left) break;
    x = Math.max(x,right);
  }
  return x <= maximum ? x : preferred;
}

function drawDiagram(geometry, legend, types, paint, width, height, style, boundaryMarkers) {
  const { nodes, lines, labels } = geometry;
  const print = style.monochrome;
  const ink = style.textColor;
  const {margin} = style.layout;
  const groups = [];
  const headings = [];
  const ports = [];
  const connected = new Set(lines.flatMap(line => [line.edge.from.id,line.edge.to.id]));
  for (const { node, at, module, lines: text, size, weight, rowHeight, expanded } of nodes) {
    const { x,y } = at;
    const fill = !module.modules ? style.moduleFill : (print ? undefined : module.fill)
      ?? (module.ancestors.length ? style.subsystemFill : style.systemFill);
    groups.push(`<rect data-module="${xml(module.id)}" x="${n(x)}" y="${n(y)}" width="${n(node.width)}" height="${n(node.height)}" rx="${expanded ? style.systemRadius : style.moduleRadius}" fill="${fill}" stroke="${expanded ? style.systemBorderColor : style.moduleBorderColor}" stroke-width="${expanded ? style.systemBorderWidth : style.moduleBorderWidth}"/>`);
    const fontStyle = { size, leading: rowHeight, weight, color: ink, anchor: expanded ? 'start' : 'middle' };
    const center = y + (node.height - (text.length-1)*rowHeight)/2 + size*0.34;
    const textX = expanded ? groupHeadingX(at,node,text,size,rowHeight,lines,style) : x+node.width/2;
    headings.push({ module,expanded,lines:text,style:fontStyle,x:textX,y:expanded?y+size+9:center });
    for (const p of node.ports ?? []) {
      if (!connected.has(p.id)) continue;
      const portX = x+p.x;
      const portY = y+p.y;
      const mark = module.modules && boundaryMarkers ? boundaryMarker(boundaryMarkers,portX,portY,style) : '';
      ports.push(`<g data-port="${xml(p.id.slice(2))}" data-x="${n(portX)}" data-y="${n(portY)}">${mark}</g>`);
    }
  }

  const masks = [];
  const gaps = crossingGaps(lines);
  const continued = new Set(lines.filter(line => line.source && line.edge.from.port).map(line => `${line.edge.type}|${line.edge.from.id}`));
  const markers = new Map(types.map((type,i) => [type.id,`block-arrow-${i}`]));
  const twoWayTypes = new Set(lines.filter(line => line.edge.bidirectional).map(line => line.edge.type));
  const {arrowLength,arrowWidth,lineWidth} = style;
  const center = arrowWidth/2;
  const definitions = types.flatMap(type => {
    const id = markers.get(type.id);
    const common = `markerWidth="${arrowLength}" markerHeight="${arrowWidth}" refY="${center}" orient="auto" markerUnits="userSpaceOnUse"`;
    const color = paint(type.id);
    const open = style.arrowHead === 'open';
    const inset = open ? Math.min(1.4,arrowWidth/4,lineWidth/2) : 0.5;
    const arrowPaint = open ? `fill="none" stroke="${color}" stroke-width="${inset*2}" stroke-linecap="round" stroke-linejoin="round"` : `fill="${color}"`;
    const endX = arrowLength-inset;
    const baseX = open ? inset : 0;
    const tipX = open ? endX : arrowLength;
    const top = open ? inset : 0;
    const bottom = arrowWidth-top;
    const close = open ? '' : 'Z';
    const end = `<marker id="${id}" ${common} refX="${endX}"><path d="M${baseX} ${top}L${tipX} ${center}L${baseX} ${bottom}${close}" ${arrowPaint}/></marker>`;
    const start = `<marker id="${id}-start" ${common} refX="${inset}"><path d="M${arrowLength-baseX} ${top}L${arrowLength-tipX} ${center}L${arrowLength-baseX} ${bottom}${close}" ${arrowPaint}/></marker>`;
    return twoWayTypes.has(type.id) ? [end,start] : [end];
  });
  const paths = lines.map((line,i) => {
    const { edge, points } = line;
    const path = points.map((p,j) => `${j?'L':'M'}${n(p.x)} ${n(p.y)}`).join('');
    const stop = line.target && !continued.has(`${edge.type}|${edge.to.id}`);
    const begin = line.source && edge.bidirectional;
    const marker = markers.get(edge.type);
    const mask = gaps[i].length ? ` mask="url(#block-gap-${i})"` : '';
    if (mask) {
      const holes = gaps[i].map(p => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="${n(3.15+lineWidth/2)}" fill="#000000"/>`).join('');
      masks.push(`<mask id="block-gap-${i}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="${width+16}" height="${height+16}"><rect x="-8" y="-8" width="${width+16}" height="${height+16}" fill="#FFFFFF"/>${holes}</mask>`);
    }
    return `<path data-connection="${xml(edge.id)}" data-type="${xml(edge.type)}" d="${path}" stroke="${paint(edge.type)}"${stop?` marker-end="url(#${marker})"`:''}${begin?` marker-start="url(#${marker}-start)"`:''}${mask}/>`;
  });

  const dots = junctions(lines).map(({ p,type }) => `<circle data-junction="${xml(type)}" cx="${n(p.x)}" cy="${n(p.y)}" r="${lineWidth+1}" fill="${paint(type)}"/>`);
  const printMarks = style.numberedPrint && legend.entries.length ? printBadges(lines,new Map(legend.entries.map(entry => [entry.id,entry.code]))).map(p => {
    return `<g data-print-key="${p.code}"><circle cx="${n(p.x)}" cy="${n(p.y)}" r="${p.radius}" fill="#FFFFFF" stroke="#222222"/><text x="${n(p.x)}" y="${n(p.y+3.5)}" text-anchor="middle" font-size="10" fill="#222222">${p.code}</text></g>`;
  }) : [];

  function image(family, fallback) {
    const title = '<desc id="block-description">Module and connection diagram</desc>';
    const legendItems = legend.entries.map(type => (
      `<g data-bus-type="${xml(type.id)}"><path d="M${type.x} ${n(type.y-style.legendText.size*5/14)}h${style.legendSwatchWidth}" stroke="${paint(type.id)}" stroke-width="${lineWidth}"/>${words(type.lines,type.x+style.legendSwatchWidth+9,type.y,{...style.legendText,leading:style.legendText.size+4,color:ink},fallback)}</g>`
    ));
    const text = headings.map(item => {
      const markup = words(item.lines,item.x,item.y,item.style,fallback);
      return item.expanded ? `<g data-system-heading="${xml(item.module.id)}">${markup}</g>` : markup;
    });
    const edgeText = labels.map(item => `<g data-connection-label="${xml(item.edge.id)}">${words(item.edge.lines,item.x,item.y,{...style.connectionText,leading:style.connectionText.size+4,color:ink,anchor:'middle'},fallback)}</g>`);
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${family}" role="img" aria-labelledby="block-description">`,
      title, `<defs>${definitions.join('')}${masks.join('')}</defs>`,
      ...(legendItems.length ? [`<g data-legend="top-left">${legendItems.join('')}</g>`] : []),
      `<g data-plot="block-diagram" transform="translate(${margin} ${legend.height})">`,
      ...groups, `<g fill="none" stroke-width="${lineWidth}" stroke-linejoin="${style.lineJoin}">${paths.join('')}</g>`,
      ...dots, ...ports, ...text, ...edgeText, ...printMarks, '</g></svg>'
    ].join('\n');
  }
  return image;
}

export async function renderBlock(model, fallback) {
  const style = model.style;
  const {margin} = style.layout;
  let layout = await layoutBlock(model);
  let geometry = diagramGeometry(layout);
  let placement = placeBlockLabels(geometry.nodes,geometry.lines,layout.graph.width,layout.graph.height,style);
  for (const spacing of [1.55,2.2]) {
    if (!placement.collisions) break;
    const wider = await layoutBlock(model,spacing);
    const expanded = diagramGeometry(wider);
    const alternative = placeBlockLabels(expanded.nodes,expanded.lines,wider.graph.width,wider.graph.height,style);
    if (alternative.collisions < placement.collisions) {
      layout = wider;
      geometry = expanded;
      placement = alternative;
    }
  }
  geometry.labels = placement.labels;
  const used = new Set(geometry.lines.map(line => line.edge.type));
  const types = [...model.busTypes.values()].filter(type => used.has(type.id));
  const print = style.monochrome;
  const { legend: showLegend, lineColor } = model.appearance;
  const colors = showLegend && !print ? colorsFor([...model.busTypes.values()],model.config.colorSeed,style.surfaces,style.palette) : null;
  const paint = type => !showLegend ? lineColor : print ? '#222222' : colors.get(type);
  const width = Math.ceil(Math.max(250, layout.graph.width + 2*margin));
  const legend = legendLayout(showLegend ? types : [],width,style);
  const height = Math.ceil(layout.graph.height + legend.height + margin);
  const image = drawDiagram(geometry,legend,types,paint,width,height,style,model.config.boundaryMarkers);
  return { svg: image(style.svgFont), raster: fallback ? image(style.pngFont,fallback) : undefined };
}
