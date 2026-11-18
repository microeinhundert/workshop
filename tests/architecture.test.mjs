import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { build } from 'esbuild';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';

const layers = [
  ['worker/domain', ['worker/domain/', 'worker/shared/']],
  ['worker/application', ['worker/application/', 'worker/domain/', 'worker/shared/']],
  ['worker/shared', ['worker/shared/']],
  ['worker/ui', ['worker/ui/', 'worker/shared/']],
  [
    'worker/adapters/inbound',
    [
      'worker/adapters/inbound/',
      'worker/application/',
      'worker/domain/',
      'worker/shared/',
    ],
  ],
  [
    'worker/adapters/outbound',
    [
      'worker/adapters/outbound/',
      'worker/application/',
      'worker/domain/',
      'worker/shared/',
      'node_modules/purejsimage/',
    ],
  ],
];
function sourceModules(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`;
    return entry.isDirectory()
      ? sourceModules(path)
      : (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
          !entry.name.endsWith('.d.ts')
        ? [path]
        : [];
  });
}
for (const [, allowed] of layers) allowed.push('node_modules/effect/');
for (const [area, allowed] of layers) {
  if (area === 'worker/ui' || area === 'worker/adapters/inbound')
    allowed.push('node_modules/remix/');
  if (area === 'worker/adapters/inbound') allowed.push('worker/ui/');
}
const modules = layers.flatMap(([directory, allowed]) =>
  sourceModules(directory).map((file) => ({ file, allowed })),
);

describe('Architectural boundaries', () => {
  let graph;
  before(async () => {
    const { metafile } = await build({
      // Include type-only contract modules that the runtime bundle does not import.
      entryPoints: ['worker/core.ts', ...modules.map(({ file }) => file)],
      outdir: 'architecture-check',
      bundle: true,
      write: false,
      metafile: true,
      platform: 'neutral',
      format: 'esm',
      external: ['studio:assets'],
      jsx: 'automatic',
      jsxImportSource: 'remix/component',
    });
    graph = metafile.inputs;
  });

  for (const { file, allowed } of modules) {
    it(`${file} imports only inward dependencies`, () => {
      assert.ok(graph[file], 'The module must be included in the application graph');
      for (const dependency of graph[file].imports) {
        assert.ok(
          allowed.some((prefix) =>
            realpathSync(dependency.path).startsWith(realpathSync(prefix) + '/'),
          ),
          `${file} must not depend on ${dependency.path}`,
        );
      }
    });

    if (
      file.startsWith('worker/domain/') ||
      file.startsWith('worker/application/') ||
      file.startsWith('worker/shared/')
    ) {
      it(`${file} avoids direct infrastructure access`, () => {
        assert.doesNotMatch(
          readFileSync(file, 'utf8'),
          /\b(?:fetch|Request|Response)\s*\(|\bBUCKET\b|cloudflare:/,
        );
      });
    }
  }
  it('keeps inner application programs native to Effect and Result', () => {
    for (const { file } of modules.filter(({ file }) =>
      /^worker\/(domain|application)\//.test(file),
    )) {
      assert.doesNotMatch(
        readFileSync(file, 'utf8'),
        /\basync\s|\bPromise\b|\bthrow\s|Effect\.run(?:Promise|Sync|Fork)/,
        file,
      );
    }
  });
  it('does not bypass production TypeScript contracts', () => {
    for (const { file } of modules) {
      assert.doesNotMatch(
        readFileSync(file, 'utf8'),
        /@ts-(?:ignore|nocheck)|(?:as|:)\s+any\b|as\s+unknown\s+as/,
        file,
      );
    }
  });
  it('has no circular dependencies between production modules', () => {
    const visited = new Set();
    function visit(file, ancestors = []) {
      assert.ok(
        !ancestors.includes(file),
        `Dependency cycle: ${[...ancestors, file].join(' -> ')}`,
      );
      if (visited.has(file)) return;
      for (const dependency of graph[file]?.imports || []) {
        if (dependency.path.startsWith('worker/'))
          visit(dependency.path, [...ancestors, file]);
      }
      visited.add(file);
    }
    for (const file of Object.keys(graph).filter((path) => path.startsWith('worker/')))
      visit(file);
  });
});
