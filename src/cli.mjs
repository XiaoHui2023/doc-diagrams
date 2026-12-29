import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const help = 'Usage: doc-diagrams <flowchart|block-diagram> <config.json> --out <directory> [--format svg|png|both] [--check]';

async function writeImages(output, images) {
  await mkdir(output, { recursive: true });
  const pending = [];
  try {
    for (const [name, bytes] of images) {
      const dest = join(output, name);
      const temp = `${dest}.${randomUUID()}.tmp`;
      pending.push([temp, dest]);
      await writeFile(temp, bytes, { flag: 'wx' });
    }
    for (const [temp, dest] of pending) await rename(temp, dest);
  } finally {
    await Promise.all(pending.map(([temp]) => rm(temp, { force: true })));
  }
}

export async function run() {
  try {
    const { positionals, values } = parseArgs({
      options: { out: { type: 'string' }, format: { type: 'string', default: 'both' }, check: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
      allowPositionals: true
    });
    if (values.help) {
      console.log(help);
      return;
    }
    const [command, file, ...extra] = positionals;
    const mode = command === 'dut' ? 'block-diagram' : command;
    if (!['flowchart', 'block-diagram'].includes(mode) || !file || extra.length) throw new Error(help);
    if (!['svg', 'png', 'both'].includes(values.format)) throw new Error('--format must be svg, png, or both');
    if (!values.check && !values.out) throw new Error('--out <directory> is required when rendering');
    const load = mode === 'flowchart' ? (await import('./config.mjs')).loadConfig : (await import('./block-config.mjs')).loadBlock;
    const config = await load(file);
    if (values.check) {
      console.log(`Valid: ${file}`);
      return;
    }

    const render = mode === 'flowchart' ? (await import('./render.mjs')).renderFlow : (await import('./block-render.mjs')).renderBlock;
    const metadata = values.format === 'svg' ? undefined
      : JSON.parse(await readFile(new URL('../fonts/coverage.json', import.meta.url), 'utf8'));
    const { svg, raster } = await render(config, metadata && new Set(metadata.supplemental));
    const images = [];
    if (values.format !== 'png') images.push([`${command}.svg`, svg]);
    if (values.format !== 'svg') {
      const { Resvg } = await import('@resvg/resvg-js');
      const fontDirectory = fileURLToPath(new URL('../fonts/', import.meta.url));
      // Keep face selection independent of filesystem directory order.
      const fontFiles = (await readdir(fontDirectory)).filter(name => /\.(otf|ttf)$/.test(name))
        .sort().map(name => join(fontDirectory, name));
      const png = new Resvg(raster, {
        fitTo: { mode: 'zoom', value: 2 },
        font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Noto Sans CJK SC', sansSerifFamily: 'Noto Sans CJK SC' },
        logLevel: 'off'
      }).render().asPng();
      images.push([`${command}.png`, png]);
    }
    const output = resolve(values.out);
    await writeImages(output, images);
    for (const [name] of images) console.log(join(output, name));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
