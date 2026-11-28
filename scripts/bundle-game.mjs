import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';

const input = new URL('../game.ts', import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
// Erase TypeScript before the original JavaScript minification step so the
// standalone bundle keeps its original parser mode and deterministic bytes.
const { code } = await transform(await readFile(input, 'utf8'), {
  loader: 'ts',
  format: 'esm',
});
await build({
  stdin: { contents: code, sourcefile: 'game.js', loader: 'js', resolveDir: root },
  bundle: true,
  minify: true,
  format: 'iife',
  outfile: fileURLToPath(new URL('../game.bundle.js', import.meta.url)),
});
