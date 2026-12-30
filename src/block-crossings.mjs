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
  const result = lines.map(() => ({jumps: new Map(), holes: []}));
  const {crossing: mode,lineWidth,lineJoin} = style;
  if (mode === 'none') return result;
  const halfStroke = lineWidth/2;
  const polygonal = mode === 'sharp' || mode === 'square';
  const radius = Math.max(4.5,style.lineWidth*1.5+2);
  const corner = polygonal && lineJoin === 'miter' ? Math.SQRT2 : 1;
  const clearance = corner*halfStroke+0.75;
  // At a sharp apex the diagonal shoulders cross more of the lower stroke than an arc does.
  const undercut = mode === 'sharp' ? Math.hypot(halfStroke,(1+Math.SQRT2)*halfStroke)+1 : halfStroke+1.75;
  const protectedBoxes = protectedAreas(geometry,dots,style);
  const bridges = [];
  const gapAt = (p,segment) => ({...p,crossing:p,
    radius: Math.min(3.15+style.lineWidth/2,...segment.map(end => distance(p,end)*0.95))});
  const routeBounds = ([a,b]) => box(Math.min(a.x,b.x)-halfStroke,Math.min(a.y,b.y)-halfStroke,
    Math.abs(a.x-b.x)+lineWidth,Math.abs(a.y-b.y)+lineWidth);
  const routes = new Map(lines.flatMap(line => line.segments.map(segment => [segment,routeBounds(segment)])));
  const arrowAllowance = (line,segment,end) => {
    if (!polygonal) return 0;
    const marked = end === 0 ? line.source && line.edge.bidirectional && segment === line.segments[0]
      : line.target && segment === line.segments.at(-1);
    return marked ? style.arrowLength : 0;
  };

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
          if (mode !== 'gap' && segment.every((end,k) => distance(p,end) > room+arrowAllowance(lines[over],segment,k))) {
            for (const side of [1,-1]) {
              const peak = isVertical ? {x:p.x+side*radius,y:p.y} : {x:p.x,y:p.y-side*radius};
              const lowerAxis = isVertical ? 'x' : 'y';
              if (!within(peak[lowerAxis],lower[0][lowerAxis],lower[1][lowerAxis]) ||
                  lower.some((end,k) => distance(peak,end) <= undercut+arrowAllowance(lines[under],lower,k))) continue;
              const area = isVertical
                ? box(Math.min(p.x,peak.x)-clearance,p.y-room,radius+2*clearance,2*room)
                : box(p.x-room,Math.min(p.y,peak.y)-clearance,2*room,radius+2*clearance);
              if (protectedBoxes.some(bounds => touches(bounds,area)) || routes.entries().some(([other,bounds]) =>
                other !== segment && other !== lower && touches(bounds,area))) continue;
              if (mode === 'sharp') {
                const cutBox = box(peak.x-undercut,peak.y-undercut,2*undercut,2*undercut);
                if (lines[under].segments.some(other => other !== lower && touches(routes.get(other),cutBox))) continue;
              }
              const jumps = result[over].jumps.get(index) ?? [];
              const jump = {p,peak,radius,side,mode};
              jumps.push(jump);
              result[over].jumps.set(index,jumps);
              const hole = {...peak,crossing:p,radius:undercut};
              target.holes.push(hole);
              bridges.push({over,index,jump,area,hole,lower});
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
    const [{over,index,jump,hole,lower}] = bridges.splice(conflict,1);
    const jumps = result[over].jumps;
    jumps.set(index,jumps.get(index).filter(item => item !== jump));
    Object.assign(hole,gapAt(jump.p,lower));
  }
  return result;
}

export function crossingPath(line, jumps) {
  const xy = p => `${n(p.x)} ${n(p.y)}`;
  let path = `M${xy(line.points[0])}`;
  for (const [index,segment] of line.segments.entries()) {
    const [start,end] = segment;
    const axis = vertical(segment) ? 'y' : 'x';
    const direction = Math.sign(end[axis]-start[axis]);
    const bridges = (jumps.get(index) ?? []).sort((a,b) => direction*(a.p[axis]-b.p[axis]));
    for (const {p,peak,radius,side,mode} of bridges) {
      const before = {...p,[axis]:p[axis]-direction*radius};
      const after = {...p,[axis]:p[axis]+direction*radius};
      path += `L${xy(before)}`;
      if (mode === 'square') {
        path += `L${xy({...peak,[axis]:before[axis]})}L${xy({...peak,[axis]:after[axis]})}L${xy(after)}`;
      } else if (mode === 'sharp') {
        path += `L${xy(peak)}L${xy(after)}`;
      } else {
        path += `A${n(radius)} ${n(radius)} 0 0 ${Number(direction === side)} ${xy(after)}`;
      }
    }
    path += `L${xy(end)}`;
  }
  return path;
}
