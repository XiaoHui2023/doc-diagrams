import { readFile } from 'node:fs/promises';
import Ajv from 'ajv';
import { contrastRatio } from './block-colors.mjs';
import { lightPageSurfaces, resolveBlockStyle, styleNames } from './block-styles.mjs';

const schema = JSON.parse(await readFile(new URL('../schemas/block-diagram.schema.json', import.meta.url), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(schema);
const themes = {
  rtl: { legend: true, connectionLabels: 'none' },
  platform: { legend: false, connectionLabels: 'type' }
};

function insert(map, id, value, field) {
  if (map.has(id)) throw new Error(`${field}: duplicate ID "${id}"`);
  map.set(id, value);
}

function inside(module, ancestor) {
  return module.ancestors.includes(ancestor);
}

function visibleText(value, field) {
  if (!value.isWellFormed() || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(value)) {
    throw new Error(`${field}: contains a character that cannot be written to SVG`);
  }
  return value.trim();
}

function buildModel(config) {
  if (config.style && config.style !== 'dark' && !styleNames.includes(config.style)) {
    throw new Error(`/style: unknown visual style "${config.style}" (choose ${styleNames.join(', ')})`);
  }
  const preset = themes[config.theme];
  const legend = config.legend ?? (config.lineStyle !== 'print' && (preset?.legend ?? false));
  const connectionLabels = config.connectionLabels ?? (legend ? 'none' : config.theme === 'platform' ? 'type' : 'explicit');
  if (legend && config.lineStyle === 'print') {
    throw new Error('/lineStyle: a bus legend requires color; set legend to false for monochrome lines');
  }
  if (legend && connectionLabels === 'type') {
    throw new Error('/connectionLabels: a bus legend already identifies the types; use none or a distinct instance label');
  }
  const style = resolveBlockStyle(config.style, config.visual, config.lineStyle ?? (legend ? 'color' : undefined));
  if (style.arrowWidth <= style.lineWidth) {
    throw new Error('/visual/arrowWidth: the head must be wider than its line so the direction is visible');
  }
  if (config.visual?.arrowStrokeWidth !== undefined && style.arrowHead !== 'open') {
    throw new Error('/visual/arrowStrokeWidth: set arrowHead to open when specifying an outline stroke');
  }
  if (style.arrowHead === 'open' && style.arrowStrokeWidth * 2 >= Math.min(style.arrowLength, style.arrowWidth)) {
    throw new Error('/visual/arrowStrokeWidth: use less than half of the arrow length and width');
  }
  const appearance = {legend, connectionLabels, lineColor: (config.lineColor ?? style.lineColor).toUpperCase()};
  const surfaces = new Set([...lightPageSurfaces,...[style.systemFill,style.subsystemFill,style.moduleFill].filter(fill => fill !== 'none')]);
  const points = config.boundaryMarkers?.points;
  if (points) {
    const twiceArea = points.reduce((sum, [x,y], index) => {
      const [nextX,nextY] = points[(index+1) % points.length];
      return sum + x*nextY - y*nextX;
    }, 0);
    if (Math.abs(twiceArea) < 0.01) throw new Error('/boundaryMarkers/points: polygon area is too small');
  }
  const modules = new Map();
  function readModules(items, field, ancestors = [], folded) {
    for (const [index, input] of items.entries()) {
      const location = `${field}/${index}`;
      if (input.fill && input.fill !== 'none' && !style.monochrome) {
        if (contrastRatio(input.fill,style.textColor) < 4.5) {
          throw new Error(`${location}/fill: group fill needs 4.5:1 text contrast`);
        }
        surfaces.add(input.fill);
      }
      const ports = new Map();
      for (const [i, port] of (input.ports ?? []).entries()) {
        insert(ports, port.id, port, `${location}/ports/${i}/id`);
      }
      const name = visibleText(input.name, `${location}/name`);
      const module = { ...input, name, ancestors, folded, ports };
      insert(modules, module.id, module, `${location}/id`);
      readModules(input.modules ?? [], `${location}/modules`, [...ancestors, module.id],
        folded ?? (input.collapsed ? module.id : undefined));
    }
  }
  readModules(config.modules, '/modules');
  style.surfaces = [...surfaces];
  style.palette = (style.palette ?? []).map(color => color.toUpperCase());
  const hasContrast = (color,ratio) => style.surfaces.every(surface => contrastRatio(color,surface) >= ratio);
  if (!hasContrast(style.textColor,4.5)) throw new Error('/visual/textColor: text needs 4.5:1 contrast on diagram surfaces');
  if (!appearance.legend && !hasContrast(appearance.lineColor,3)) {
    throw new Error('/lineColor: lines need 3:1 contrast on diagram surfaces');
  }
  if (appearance.legend &&
      (style.palette.some(color => !hasContrast(color,3)) || new Set(style.palette).size !== style.palette.length)) {
    throw new Error('/visual/palette: palette colors must be unique and have 3:1 contrast on diagram surfaces');
  }
  const busTypes = new Map();
  const names = new Set();
  const colors = new Set();
  for (const [index, input] of config.busTypes.entries()) {
    const field = `/busTypes/${index}`;
    const name = visibleText(input.name, `${field}/name`);
    const color = input.color?.toUpperCase();
    if (color && appearance.legend && !hasContrast(color,3)) {
      throw new Error(`${field}/color: bus color needs 3:1 contrast on diagram surfaces`);
    }
    if (names.has(name)) throw new Error(`${field}/name: duplicate bus type name "${name}"`);
    if (colors.has(color)) throw new Error(`${field}/color: duplicate bus type color "${color}"`);
    if (color) colors.add(color);
    names.add(name);
    insert(busTypes, input.id, { ...input, name, color }, `${field}/id`);
  }

  function endpoint(id, field) {
    const [moduleId, portId] = id.split(':');
    const module = modules.get(moduleId);
    if (!module) throw new Error(`${field}: unknown module "${moduleId}"`);
    const port = module.ports.get(portId);
    if (portId && !port) throw new Error(`${field}: unknown port "${id}"`);
    return { id, module, port };
  }

  function checkDirection(end, other, expected, field) {
    if (!end.port) return;
    if (expected !== 'bidirectional' && inside(other.module, end.module.id)) {
      expected = expected === 'in' ? 'out' : 'in';
    }
    if (end.port.direction !== expected && end.port.direction !== 'bidirectional') {
      throw new Error(`${field}: port "${end.id}" must have direction ${expected}`);
    }
  }

  const namedInstances = legend && connectionLabels === 'explicit' ? new Map() : null;
  const instances = new Map();
  if (namedInstances) {
    for (const {type} of config.connections) instances.set(type, (instances.get(type) ?? 0) + 1);
  }
  const connections = new Map();
  for (const [index, input] of config.connections.entries()) {
    const field = `/connections/${index}`;
    const type = busTypes.get(input.type);
    if (!type) throw new Error(`${field}/type: unknown bus type "${input.type}"`);
    const from = endpoint(input.from, `${field}/from`);
    const to = endpoint(input.to, `${field}/to`);
    if (from.id === to.id) throw new Error(`${field}/to: source and target must differ`);
    const bidirectional = input.direction === 'bidirectional';
    checkDirection(from, to, bidirectional ? 'bidirectional' : 'out', `${field}/from`);
    checkDirection(to, from, bidirectional ? 'bidirectional' : 'in', `${field}/to`);
    const widths = new Set([input.width, type.width, from.port?.width, to.port?.width].filter(Boolean));
    if (widths.size > 1) throw new Error(`${field}/width: conflicting widths (${[...widths].join(', ')})`);
    const explicit = input.label && visibleText(input.label, `${field}/label`);
    if (namedInstances && explicit) {
      const used = namedInstances.get(type.id) ?? new Set();
      if (instances.get(type.id) < 2 || explicit === type.name || used.has(explicit)) {
        throw new Error(`${field}/label: with a bus legend, label only repeated bus types with distinct instance names`);
      }
      used.add(explicit);
      namedInstances.set(type.id, used);
    }
    const label = appearance.connectionLabels === 'none' ? undefined
      : explicit ?? (appearance.connectionLabels === 'type' ? type.name : undefined);
    insert(connections, input.id, { ...input, label, from, to, bidirectional }, `${field}/id`);
  }
  return { config, appearance, style, modules, busTypes, connections };
}

export async function loadBlock(file) {
  try {
    const config = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    if (config?.kind === 'dut') config.kind = 'block-diagram';
    if (!validate(config)) {
      throw new Error(validate.errors.map(({ instancePath, message, params }) => {
        const field = params.additionalProperty ?? params.missingProperty;
        return `${instancePath || '/'} ${message}${field ? ` (${field})` : ''}`;
      }).join('\n'));
    }
    return buildModel(config);
  } catch (error) {
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}
