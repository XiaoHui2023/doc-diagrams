import ELK from 'elkjs/lib/elk.bundled.js';

const elk = new ELK();
const rootId = '$block-root';
const moduleId = id => `m:${id}`;
const sideOrder = ['north', 'east', 'south', 'west'];
const swappedSide = {north:'west',east:'south',south:'east',west:'north'};

function portList(module,sideways) {
  const sideOf = port => sideways ? port.side : swappedSide[port.side];
  return sideOrder.flatMap(side => {
    const matching = [...module.ports.values()].filter(port => sideOf(port) === side);
    if (side === 'south' || side === 'west') matching.reverse();
    return matching;
  }).map((port, index) => ({
    id: `p:${module.id}:${port.id}`,
    width: 0, height: 0,
    layoutOptions: { 'elk.port.side': sideOf(port).toUpperCase(), 'elk.port.index': String(index) }
  }));
}

function commonOwner(source, target) {
  if (source.ancestors.includes(target.id)) return target.id;
  if (target.ancestors.includes(source.id)) return source.id;
  return source.ancestors.findLast(id => target.ancestors.includes(id));
}

// ELK's native downward layout can return diagonal sections across nested groups.
// Reflect the rightward layout over the x=y axis so every section retains its orthogonality.
function swapAxes(node) {
  [node.x,node.y] = [node.y,node.x];
  [node.width,node.height] = [node.height,node.width];
  for (const port of node.ports ?? []) [port.x,port.y] = [port.y,port.x];
  for (const edge of node.edges ?? []) {
    for (const section of edge.sections ?? []) {
      for (const point of [section.startPoint,...(section.bendPoints ?? []),section.endPoint]) {
        [point.x,point.y] = [point.y,point.x];
      }
    }
  }
  for (const child of node.children ?? []) swapAxes(child);
}

export async function layoutBlock(model, labelSpacing = 1) {
  const style = model.style;
  const label = style.connectionText;
  const labelSize = label.size;
  const {nodeGap,layerGap,groupPadding,moduleMinWidth,labelMaxWidth} = style.layout;
  const texts = new Map([...model.connections.values()].map(edge => [edge.id,label.wrap(edge.label,labelMaxWidth)]));
  let labelWidth = 0;
  let labelHeight = 0;
  for (const lines of texts.values()) {
    if (!lines.length) continue;
    labelWidth = Math.max(labelWidth,...lines.map(line => label.measure(line)));
    labelHeight = Math.max(labelHeight,lines.length*(labelSize+4));
  }
  const sideways = model.config.direction !== 'down';
  const spacing = {
    'elk.spacing.nodeNode': String(nodeGap),
    'elk.layered.spacing.nodeNodeBetweenLayers': String(layerGap),
    'elk.spacing.edgeEdge': '12',
    ...(labelWidth ? {
      'elk.layered.spacing.nodeNodeBetweenLayers': String(Math.ceil(Math.max(layerGap,labelSpacing*(sideways ? labelWidth+24 : labelHeight+26)))),
      'elk.spacing.nodeNode': String(Math.ceil(Math.max(nodeGap,labelSpacing*(sideways ? labelHeight+18 : labelWidth+22)))),
      'elk.spacing.edgeEdge': String(Math.ceil(labelSpacing*(labelHeight+7)))
    } : {})
  };
  const graph = {
    id: rootId,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.layered.mergeEdges': 'false',
      'elk.spacing.edgeNode': '13',
      'elk.layered.spacing.edgeNodeBetweenLayers': '13',
      ...spacing,
      'elk.padding': '[top=0,left=0,bottom=0,right=0]'
    },
    children: [], edges: []
  };
  const graphNodes = new Map();
  const headings = new Map();
  for (const module of model.modules.values()) {
    if (module.folded) continue;
    const typography = module.modules ? style.systemText : style.moduleText;
    const {size} = typography;
    const expanded = module.modules && !module.collapsed;
    const lines = typography.wrap(module.name,expanded ? 320 : 210);
    const ports = portList(module,sideways);
    const width = Math.ceil(Math.max(moduleMinWidth, ...lines.map(line => typography.measure(line) + 28)));
    const rowHeight = size + 4;
    const height = Math.max(48, lines.length * rowHeight + 19);
    const node = {
      id: moduleId(module.id),
      width: sideways ? width : height,
      height: sideways ? height : width,
      ports,
      layoutOptions: {}
    };
    if (ports.length) node.layoutOptions['elk.portConstraints'] = 'FIXED_ORDER';
    if (expanded) {
      node.children = [];
      node.edges = [];
      Object.assign(node.layoutOptions,spacing);
      const top = lines.length * rowHeight + groupPadding + 3;
      const bottom = Math.max(groupPadding,labelHeight+9);
      node.layoutOptions['elk.padding'] = sideways
        ? `[top=${top},left=${groupPadding},bottom=${bottom},right=${groupPadding}]`
        : `[top=${groupPadding},left=${top},bottom=${groupPadding},right=${bottom}]`;
      node.layoutOptions['elk.nodeSize.constraints'] = 'MINIMUM_SIZE';
      node.layoutOptions['elk.nodeSize.minimum'] = `(${node.width},${node.height})`;
    }
    graphNodes.set(module.id, node);
    headings.set(node.id, { module, lines, typography, rowHeight, expanded });
    const parent = graphNodes.get(module.ancestors.at(-1)) ?? graph;
    parent.children.push(node);
  }

  function visible(end) {
    if (end.module.folded) {
      const module = model.modules.get(end.module.folded);
      return { module, id: moduleId(module.id), port: false };
    }
    const id = end.port ? `p:${end.id}` : moduleId(end.module.id);
    return { module: end.module, id, port: Boolean(end.port) };
  }

  const connections = new Map();
  for (const edge of model.connections.values()) {
    const from = visible(edge.from);
    const to = visible(edge.to);
    if ((edge.from.module.folded || edge.to.module.folded) && from.module.id === to.module.id) continue;
    const id = `e:${edge.id}`;
    const lines = texts.get(edge.id);
    const routed = { id, sources: [from.id], targets: [to.id] };
    if (edge.role === 'main') routed.layoutOptions = { 'elk.layered.priority.direction': '50' };
    connections.set(id, { ...edge, from, to, lines });
    const group = graphNodes.get(commonOwner(from.module, to.module)) ?? graph;
    group.edges.push(routed);
  }

  try {
    const result = await elk.layout(graph);
    if (!sideways) swapAxes(result);
    return { graph: result, headings, connections };
  } catch (error) {
    throw new Error(`Block diagram layout could not place the configured module hierarchy: ${error.message}`, { cause: error });
  }
}
