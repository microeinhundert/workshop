import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { build } from 'esbuild';
import { readdirSync, readFileSync } from 'node:fs';

const layers = [
  ['worker/domain', ['worker/domain/', 'worker/shared/']],
  ['worker/application', ['worker/application/', 'worker/domain/', 'worker/shared/']],
  ['worker/shared', ['worker/shared/']],
  ['worker/ui', ['worker/ui/', 'worker/shared/']],
];
const modules = layers.flatMap(([directory, allowed]) =>
  readdirSync(directory)
    .filter((name) => name.endsWith('.js'))
    .map((name) => ({ file: `${directory}/${name}`, allowed })),
);

describe('Architectural boundaries', () => {
  let graph;
  before(async () => {
    const { metafile } = await build({
      // Include type-only contract modules that the runtime bundle does not import.
      entryPoints: ['worker/core.js', ...modules.map(({ file }) => file)],
      outdir: 'architecture-check',
      bundle: true,
      write: false,
      metafile: true,
      platform: 'neutral',
      format: 'esm',
      loader: { '.html': 'text' },
    });
    graph = metafile.inputs;
  });

  for (const { file, allowed } of modules) {
    it(`${file} imports only inward dependencies`, () => {
      assert.ok(graph[file], 'The module must be included in the application graph');
      for (const dependency of graph[file].imports) {
        assert.ok(
          allowed.some((prefix) => dependency.path.startsWith(prefix)),
          `${file} must not depend on ${dependency.path}`,
        );
      }
    });

    if (!file.startsWith('worker/ui/')) {
      it(`${file} avoids direct infrastructure access`, () => {
        assert.doesNotMatch(
          readFileSync(file, 'utf8'),
          /\b(?:fetch|Request|Response)\s*\(|\bBUCKET\b|cloudflare:/,
        );
      });
    }
  }
});
