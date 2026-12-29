import ELK from 'elkjs/lib/elk.bundled.js';

const elk = new ELK();
const rootId = '$block-root';
const moduleId = id => `m:${id}`;
const sideOrder = ['north', 'east', 'south', 'west'];

function portList(module) {
  return sideOrder.flatMap(side => {
    const matching = [...module.ports.values()].filter(port => port.side === side);
    if (side === 'south' || side === 'west') matching.reverse();
    return matching;
  }).map((port, index) => ({
    id: `p:${module.id}:${port.id}`,
    width: 0, height: 0,
    layoutOptions: { 'elk.port.side': port.side.toUpperCase(), 'elk.port.index': String(index) }
  }));
}

function commonOwner(source, target) {
  if (source.ancestors.includes(target.id)) return target.id;
  if (target.ancestors.includes(source.id)) return source.id;
  return source.ancestors.findLast(id => target.ancestors.includes(id));
}

export async function layoutBlock(model, labelSpacing = 1) {
  const style = model.style;
  const labelSize = style.connectionText.size;
  const texts = new Map([...model.connections.values()].map(edge => [edge.id,style.wrap(edge.label,labelSize,190)]));
  let labelWidth = 0;
  let labelHeight = 0;
  for (const lines of texts.values()) {
    if (!lines.length) continue;
    labelWidth = Math.max(labelWidth,...lines.map(line => style.measure(line,labelSize)));
    labelHeight = Math.max(labelHeight,lines.length*(labelSize+4));
  }
  const sideways = model.config.direction !== 'down';
  const spacing = labelWidth ? {
    'elk.layered.spacing.nodeNodeBetweenLayers': String(Math.ceil(labelSpacing*(sideways ? labelWidth+24 : labelHeight+26))),
    'elk.spacing.nodeNode': String(Math.ceil(labelSpacing*(sideways ? labelHeight+18 : labelWidth+22))),
    'elk.spacing.edgeEdge': String(Math.ceil(labelSpacing*(labelHeight+7)))
  } : {};
  const graph = {
    id: rootId,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': (model.config.direction ?? 'right').toUpperCase(),
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.layered.mergeEdges': 'false',
      'elk.spacing.edgeEdge': '12',
      'elk.spacing.edgeNode': '13',
      'elk.layered.spacing.edgeNodeBetweenLayers': '13',
      'elk.layered.spacing.nodeNodeBetweenLayers': '40',
      ...spacing,
      'elk.padding': '[top=0,left=0,bottom=0,right=0]'
    },
    children: [], edges: []
  };
  const graphNodes = new Map();
  const headings = new Map();
  for (const module of model.modules.values()) {
    if (module.folded) continue;
    const {size,weight} = module.modules ? style.systemText : style.moduleText;
    const expanded = module.modules && !module.collapsed;
    const lines = style.wrap(module.name,size,expanded ? 320 : 210);
    const ports = portList(module);
    const width = Math.ceil(Math.max(110, ...lines.map(line => style.measure(line,size) + 28)));
    const rowHeight = size + 4;
    const node = {
      id: moduleId(module.id),
      width,
      height: Math.max(48, lines.length * rowHeight + 19),
      ports,
      layoutOptions: {}
    };
    if (ports.length) node.layoutOptions['elk.portConstraints'] = 'FIXED_ORDER';
    if (expanded) {
      node.children = [];
      node.edges = [];
      Object.assign(node.layoutOptions,spacing);
      node.layoutOptions['elk.padding'] = `[top=${lines.length * rowHeight + 21},left=18,bottom=${Math.max(18,labelHeight+9)},right=18]`;
      node.layoutOptions['elk.nodeSize.constraints'] = 'MINIMUM_SIZE';
      node.layoutOptions['elk.nodeSize.minimum'] = `(${width},${node.height})`;
    }
    graphNodes.set(module.id, node);
    headings.set(node.id, { module, lines, size, weight, rowHeight, expanded });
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
    return { graph: await elk.layout(graph), headings, connections };
  } catch (error) {
    throw new Error(`Block diagram layout could not place the configured module hierarchy: ${error.message}`, { cause: error });
  }
}
