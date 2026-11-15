import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const { metafile } = await build({
  entryPoints: ['worker/core.js'],
  bundle: true,
  write: false,
  metafile: true,
  platform: 'neutral',
  format: 'esm',
  loader: { '.html': 'text' },
});
for (const [file, module] of Object.entries(metafile.inputs)) {
  let allowed;
  if (file.startsWith('worker/domain/')) allowed = ['worker/domain/', 'worker/shared/'];
  if (file.startsWith('worker/application/'))
    allowed = ['worker/application/', 'worker/domain/'];
  if (file.startsWith('worker/shared/')) allowed = ['worker/shared/'];
  if (!allowed) continue;
  for (const dependency of module.imports) {
    assert.ok(
      allowed.some((prefix) => dependency.path.startsWith(prefix)),
      `${file} must not depend on ${dependency.path}`,
    );
  }
  const source = readFileSync(file, 'utf8');
  assert.ok(
    !/\b(?:fetch|Request|Response)\s*\(|\bBUCKET\b|cloudflare:/.test(source),
    `${file} must not access transport or infrastructure directly`,
  );
}
console.log(
  'PASS: domain and application dependencies point inward; infrastructure stays in adapters',
);
