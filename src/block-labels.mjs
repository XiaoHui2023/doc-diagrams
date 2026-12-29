const overlap = (a,b) => a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
const rect = (x,y,width,height) => ({x,y,right:x+width,bottom:y+height});

function clearances(nodes, lines, style) {
  const obstacles = [];
  for (const {node,at,expanded,lines:headings,rowHeight} of nodes) {
    const {x,y} = at;
    const {width,height} = node;
    if (!expanded) {
      obstacles.push(rect(x-2,y-2,width+4,height+4));
      continue;
    }
    obstacles.push(
      rect(x-2,y-2,4,height+4), rect(x+width-2,y-2,4,height+4),
      rect(x-2,y-2,width+4,headings.length*rowHeight+style.layout.groupPadding), rect(x-2,y+height-2,width+4,4)
    );
  }
  for (const {segments} of lines) {
    for (const [a,b] of segments) {
      obstacles.push(rect(Math.min(a.x,b.x)-2,Math.min(a.y,b.y)-2,Math.abs(a.x-b.x)+4,Math.abs(a.y-b.y)+4));
    }
  }
  return obstacles;
}

function candidates(segments,width,height) {
  const placements = [];
  for (const [a,b] of segments) {
    const horizontal = Math.abs(a.y-b.y) < 0.001;
    for (const fraction of [0.5,0.3,0.7,0.15,0.85]) {
      const x = a.x+(b.x-a.x)*fraction;
      const y = a.y+(b.y-a.y)*fraction;
      const sides = horizontal ? [[x-width/2,y-height-5],[x-width/2,y+5]]
        : [[x+5,y-height/2],[x-width-5,y-height/2]];
      for (const [side,[left,top]] of sides.entries()) {
        const shortfall = horizontal ? Math.max(0,width-Math.abs(a.x-b.x)) : Math.max(0,height-Math.abs(a.y-b.y));
        const rank = (horizontal ? 0 : 3) + side + shortfall/8 + Math.abs(0.5-fraction);
        placements.push({box:rect(left,top,width,height),rank});
      }
    }
  }
  return placements;
}

export function placeBlockLabels(nodes,lines,width,height,style) {
  const routes = new Map();
  for (const {edge,segments} of lines) {
    if (!edge.lines.length) continue;
    const route = routes.get(edge.id) ?? {edge,segments:[]};
    route.segments.push(...segments);
    routes.set(edge.id,route);
  }
  if (!routes.size) return {labels:[],collisions:0};
  const obstacles = clearances(nodes,lines,style);
  const plot = rect(-12,-12,width+24,height+24);
  const fontSize = style.connectionText.size;
  const leading = fontSize+4;
  const planned = [...routes.values()].map(({edge,segments}) => {
    const labelWidth = Math.ceil(Math.max(...edge.lines.map(line => style.connectionText.measure(line)))) + 6;
    const labelHeight = (edge.lines.length-1)*leading + fontSize+2;
    const options = candidates(segments,labelWidth,labelHeight).map(option => {
      const {box} = option;
      const clips = box.x < plot.x || box.y < plot.y || box.right > plot.right || box.bottom > plot.bottom;
      return {...option, conflicts: Number(clips)+obstacles.filter(other => overlap(box,other)).length};
    });
    return {edge,options,free: options.filter(item => !item.conflicts).length};
  }).sort((a,b) => a.free-b.free);

  const placed = [];
  let collisions = 0;
  for (const {edge,options} of planned) {
    let best;
    for (const candidate of options) {
      const count = candidate.conflicts+placed.filter(item => overlap(item.box,candidate.box)).length;
      const score = count*1000+candidate.rank;
      if (!best || score < best.score) best = {...candidate,count,score};
    }
    if (!best) continue;
    collisions += best.count;
    placed.push({edge,box:best.box,x:(best.box.x+best.box.right)/2,y:best.box.y+fontSize-2});
  }
  return {labels:placed,collisions};
}
