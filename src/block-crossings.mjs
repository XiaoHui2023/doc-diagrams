import { n } from './diagram-text.mjs';

const vertical = ([a,b]) => Math.abs(a.x-b.x) < 0.001;
const within = (v,a,b) => Math.min(a,b)+0.001 < v && v < Math.max(a,b)-0.001;
const distance = (a,b) => Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const box = (x,y,w,h) => ({x,y,right:x+w,bottom:y+h});
const touches = (a,b) => a.x <= b.right && a.right >= b.x && a.y <= b.bottom && a.bottom >= b.y;

function crossing(a,b) {
  if (vertical(a) === vertical(b)) return;
  const [upright, flat] = vertical(a) ? [a,b] : [b,a];
  const {x} = upright[0];
  const {y} = flat[0];
  if (within(x,flat[0].x,flat[1].x) && within(y,upright[0].y,upright[1].y)) return {x,y};
}

function protectedAreas({nodes, labels}, dots, style) {
  const boxes = labels.map(label => label.box);
  for (const {node,at,expanded,lines,rowHeight} of nodes) {
    const {x,y} = at;
    const {width,height} = node;
    if (expanded) {
      boxes.push(box(x-1,y-1,width+2,lines.length*rowHeight+style.layout.groupPadding+2),
        box(x-1,y,2,height),box(x+width-1,y,2,height),box(x,y+height-1,width,2));
    } else {
      boxes.push(box(x-1,y-1,width+2,height+2));
    }
  }
  const r = style.lineWidth+2;
  for (const {p} of dots) boxes.push(box(p.x-r,p.y-r,2*r,2*r));
  return boxes;
}

export function planCrossings(geometry, dots, style) {
  const {lines} = geometry;
  const result = lines.map(() => ({arcs: new Map(), holes: []}));
  const radius = Math.max(4.5,style.lineWidth*1.5+2);
  const clearance = style.lineWidth/2+0.75;
  const protectedBoxes = protectedAreas(geometry,dots,style);
  const bridges = [];
  const gapAt = (p,segment) => ({...p,crossing:p,
    radius: Math.min(3.15+style.lineWidth/2,...segment.map(end => distance(p,end)*0.95))});
  const halfStroke = style.lineWidth/2;
  const routes = lines.flatMap(line => line.segments.map(segment => {
    const [a,b] = segment;
    return {segment, bounds: box(Math.min(a.x,b.x)-halfStroke,Math.min(a.y,b.y)-halfStroke,
      Math.abs(a.x-b.x)+style.lineWidth,Math.abs(a.y-b.y)+style.lineWidth)};
  }));

  for (const [i,line] of lines.entries()) {
    for (let j=i+1;j<lines.length;j++) {
      const other = lines[j];
      if (line.edge.id === other.edge.id) continue;
      const over = other.edge.role === 'main' && line.edge.role !== 'main' ? j : i;
      const under = over === i ? j : i;
      for (const [index,segment] of lines[over].segments.entries()) {
        for (const lower of lines[under].segments) {
          const p = crossing(segment,lower);
          if (!p) continue;
          const target = result[under];
          if (target.holes.some(hole => distance(hole.crossing,p)<0.001)) continue;
          const isVertical = vertical(segment);
          const room = radius+clearance;
          let bridged = false;
          if (style.crossing === 'bridge' && segment.every(end => distance(p,end) > room)) {
            for (const side of [1,-1]) {
              const peak = isVertical ? {x:p.x+side*radius,y:p.y} : {x:p.x,y:p.y-side*radius};
              const lowerAxis = isVertical ? 'x' : 'y';
              if (!within(peak[lowerAxis],lower[0][lowerAxis],lower[1][lowerAxis]) ||
                  lower.some(end => distance(peak,end) <= clearance+1)) continue;
              const area = isVertical
                ? box(Math.min(p.x,peak.x)-clearance,p.y-room,radius+2*clearance,2*room)
                : box(p.x-room,Math.min(p.y,peak.y)-clearance,2*room,radius+2*clearance);
              if (protectedBoxes.some(bounds => touches(bounds,area)) || routes.some(route =>
                route.segment !== segment && route.segment !== lower && touches(route.bounds,area))) continue;
              const arcs = result[over].arcs.get(index) ?? [];
              const arc = {p,radius,side};
              arcs.push(arc);
              result[over].arcs.set(index,arcs);
              const hole = {...peak,crossing:p,radius:clearance+1};
              target.holes.push(hole);
              bridges.push({over,index,arc,area,hole,lower});
              protectedBoxes.push(area);
              bridged = true;
              break;
            }
          }
          if (!bridged) target.holes.push(gapAt(p,lower));
        }
      }
    }
  }
  // A third route can add a mask to the bridge's own stroke. Moving that mask back to its
  // original crossing may affect an earlier bridge, so recheck after each demotion.
  while (true) {
    const conflict = bridges.findIndex(({over,area}) => result[over].holes.some(hole =>
      touches(area,box(hole.x-hole.radius,hole.y-hole.radius,2*hole.radius,2*hole.radius))));
    if (conflict < 0) break;
    const [{over,index,arc,hole,lower}] = bridges.splice(conflict,1);
    const arcs = result[over].arcs;
    arcs.set(index,arcs.get(index).filter(item => item !== arc));
    Object.assign(hole,gapAt(arc.p,lower));
  }
  return result;
}

export function crossingPath(line, arcs) {
  const xy = p => `${n(p.x)} ${n(p.y)}`;
  let path = `M${xy(line.points[0])}`;
  for (const [index,segment] of line.segments.entries()) {
    const [start,end] = segment;
    const axis = vertical(segment) ? 'y' : 'x';
    const direction = Math.sign(end[axis]-start[axis]);
    const bridges = (arcs.get(index) ?? []).sort((a,b) => direction*(a.p[axis]-b.p[axis]));
    for (const {p,radius,side} of bridges) {
      const before = {...p,[axis]:p[axis]-direction*radius};
      const after = {...p,[axis]:p[axis]+direction*radius};
      path += `L${xy(before)}A${n(radius)} ${n(radius)} 0 0 ${Number(direction === side)} ${xy(after)}`;
    }
    path += `L${xy(end)}`;
  }
  return path;
}
