import { assert, describe, it } from '@effect/vitest';
import { Function } from 'effect';

import { bundleResolution, type NodeResolution } from '#src/app/bundle-resolution.ts';

/**
 * The bundle's folder, as the bin names it: the real path of `dist/`, ending in a slash.
 */
const BUNDLE = 'file:///work/repository/node_modules/@microeinhundert/harness-kit/dist/';

/**
 * A resolved module, as Node's resolution answers it.
 */
interface Resolution {
  readonly url: string;
}

/**
 * What Node's own resolution answers in these tests, so that a test sees whether the hook passed a specifier on.
 */
const NODE_RESOLVED: Resolution = {
  url: 'file:///resolved-by-node.mjs',
};

/**
 * Node's own resolution, which answers {@link NODE_RESOLVED} for every specifier.
 */
const nodeResolution: NodeResolution = Function.constant(NODE_RESOLVED);

/**
 * How the hook resolves the specifier imported by the module at the given URL.
 */
const resolved = (specifier: string, parentURL: string | undefined) => {
  return bundleResolution(BUNDLE)(
    specifier,
    {
      conditions: ['node', 'import'],
      importAttributes: {},
      parentURL,
    },
    nodeResolution,
  );
};

describe('bundleResolution', () => {
  it.each([
    {
      expected: `${BUNDLE}Latch-CjM_Ktpj.mjs`,
      parent: `${BUNDLE}cli.mjs`,
      specifier: './Latch-CjM_Ktpj.mjs',
    },
    {
      expected: `${BUNDLE}Latch-CjM_Ktpj.mjs`,
      parent: `${BUNDLE}effect/cli.mjs`,
      specifier: '../Latch-CjM_Ktpj.mjs',
    },
    {
      expected: `${BUNDLE}effect/process.mjs`,
      parent: `${BUNDLE}hook-answer-Di_dTRsp.mjs`,
      specifier: './effect/process.mjs',
    },
  ])('resolves the chunk $specifier of $parent to its file in the bundle', ({ expected, parent, specifier }) => {
    assert.deepStrictEqual(resolved(specifier, parent), {
      format: 'module',
      shortCircuit: true,
      url: expected,
    });
  });

  it.each([
    {
      name: 'a builtin',
      parent: `${BUNDLE}cli.mjs`,
      specifier: 'node:fs',
    },
    {
      name: 'a package',
      parent: `${BUNDLE}cli.mjs`,
      specifier: '@microeinhundert/harness-kit',
    },
    {
      name: 'a module outside the bundle',
      parent: `${BUNDLE}cli.mjs`,
      specifier: '../package.json',
    },
    {
      name: 'a file that is no chunk',
      parent: `${BUNDLE}cli.mjs`,
      specifier: './notes.json',
    },
    {
      name: "a configuration's module",
      parent: 'file:///work/repository/harness.config.ts',
      specifier: './policies.ts',
    },
    {
      name: 'a chunk imported from a path that is not the real one',
      parent: 'file:///work/linked/dist/cli.mjs',
      specifier: './Latch-CjM_Ktpj.mjs',
    },
    {
      name: 'the entry',
      parent: undefined,
      specifier: `${BUNDLE}cli.mjs`,
    },
  ])('leaves $name to Node', ({ parent, specifier }) => {
    assert.strictEqual(resolved(specifier, parent), NODE_RESOLVED);
  });
});
