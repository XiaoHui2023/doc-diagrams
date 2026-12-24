import { readFile } from 'node:fs/promises';
import Ajv from 'ajv';

const schema = JSON.parse(await readFile(new URL('../schemas/flowchart.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(schema);

function checkReferences(config) {
  const byId = new Map();
  const outgoing = new Map();
  for (const [index, node] of config.nodes.entries()) {
    if (byId.has(node.id)) throw new Error(`/nodes/${index}/id: duplicate node "${node.id}"`);
    byId.set(node.id, node);
    outgoing.set(node.id, []);
  }

  const starts = config.nodes.filter(node => node.type === 'start');
  if (starts.length !== 1) throw new Error('/nodes: exactly one start node is required');
  const seenEdges = new Set();
  const outgoingAnchors = new Set();
  for (const [index, edge] of config.edges.entries()) {
    for (const end of ['from', 'to']) {
      if (!byId.has(edge[end])) throw new Error(`/edges/${index}/${end}: unknown node "${edge[end]}"`);
    }
    if (edge.fromAnchor) {
      const anchor = JSON.stringify([edge.from, edge.fromAnchor]);
      if (outgoingAnchors.has(anchor)) {
        throw new Error(`/edges/${index}/fromAnchor: duplicate output anchor "${edge.fromAnchor}" on "${edge.from}"`);
      }
      outgoingAnchors.add(anchor);
    }
    const identity = JSON.stringify([edge.from, edge.to, edge.label]);
    if (seenEdges.has(identity)) throw new Error(`/edges/${index}: duplicate connection`);
    seenEdges.add(identity);
    if (edge.to === starts[0].id) throw new Error(`/edges/${index}/to: a connection cannot target the start`);
    if (edge.type === 'retry' && !edge.label?.trim()) throw new Error(`/edges/${index}/label: name the retry condition`);
    outgoing.get(edge.from).push(edge);
  }

  for (const [index, node] of config.nodes.entries()) {
    const transitions = outgoing.get(node.id);
    const location = `/nodes/${index} (${node.id})`;
    if (!node.label.trim()) throw new Error(`${location}/label: expected visible text`);
    if (node.type === 'error' || node.type === 'success') {
      if (transitions.length) throw new Error(`${location}: a terminal cannot have outgoing connections`);
      continue;
    }
    if (node.type === 'decision') {
      const labels = transitions.map(edge => edge.label?.trim());
      if (labels.length < 2 || labels.some(label => !label) || new Set(labels).size !== labels.length) {
        throw new Error(`${location}: a decision needs at least two distinctly labelled branches`);
      }
    } else if (transitions.length !== 1) {
      throw new Error(`${location}: a start or action needs exactly one outgoing connection`);
    }
  }

  const reachable = new Set();
  const todo = [starts[0].id];
  while (todo.length) {
    const current = todo.pop();
    if (!reachable.has(current)) {
      reachable.add(current);
      for (const edge of outgoing.get(current)) todo.push(edge.to);
    }
  }
  for (const [index, node] of config.nodes.entries()) {
    if (!reachable.has(node.id)) throw new Error(`/nodes/${index}: "${node.id}" cannot be reached from start`);
  }

  const ends = config.nodes.filter(node => ['success', 'error'].includes(node.type)).map(node => node.id);
  const canTerminate = new Set(ends);
  for (let before = -1; before !== canTerminate.size;) {
    before = canTerminate.size;
    for (const edge of config.edges) {
      if (canTerminate.has(edge.to)) canTerminate.add(edge.from);
    }
  }
  if (canTerminate.size !== byId.size) {
    const missing = config.nodes.filter(node => !canTerminate.has(node.id)).map(node => node.id);
    throw new Error(`/nodes: no path to a terminal from ${missing.join(', ')}`);
  }
}

export async function loadConfig(file) {
  try {
    const config = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    if (!validate(config)) {
      const messages = validate.errors.map(error => {
        const property = error.params.additionalProperty ?? error.params.missingProperty;
        const allowed = error.params.allowedValues?.map(value => JSON.stringify(value)).join(', ');
        return `${error.instancePath || '/'} ${error.message}${property ? ` (${property})` : ''}${allowed ? ` [${allowed}]` : ''}`;
      });
      throw new Error(messages.join('\n'));
    }
    checkReferences(config);
    return config;
  } catch (error) {
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}
