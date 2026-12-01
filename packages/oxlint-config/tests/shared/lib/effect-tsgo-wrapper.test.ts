import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ROOT_LINT_MESSAGE, rootLintRefusal, WRAPPER_MISSING_MESSAGE, wrapperMissing } from '#src/shared/lib/effect-tsgo-wrapper.ts';

/**
 * The command line of the Oxlint that `vp lint` and `oxlint` start.
 */
const OXLINT = ['/usr/local/bin/node', '/repo/node_modules/oxlint/bin/oxlint', 'src/index.ts'];

describe('Oxlint run checks', () => {
  it('names the wrapper when Oxlint runs without the binding the wrapper sets', () => {
    assert.deepStrictEqual(wrapperMissing(OXLINT, undefined), Option.some(WRAPPER_MISSING_MESSAGE));
    assert.deepStrictEqual(wrapperMissing(['node', String.raw`C:\repo\node_modules\oxlint\bin\oxlint`], undefined), Option.some(WRAPPER_MISSING_MESSAGE));
  });

  it('names both commands that lint through the wrapper', () => {
    assert.include(WRAPPER_MISSING_MESSAGE, 'npm run lint');
    assert.include(WRAPPER_MISSING_MESSAGE, 'npx effect-tsgo --tsrs-lint vp lint');
  });

  it('accepts an Oxlint the wrapper started', () => {
    assert.isTrue(Option.isNone(wrapperMissing(OXLINT, '/repo/node_modules/@effect/tsgo-linux-x64/oxlint.node')));
  });

  it('stops an Oxlint run from the repository root, naming the command that lints from the package, and lets every other process read the root configuration', () => {
    assert.deepStrictEqual(rootLintRefusal(OXLINT), Option.some(ROOT_LINT_MESSAGE));
    assert.include(ROOT_LINT_MESSAGE, 'npm run -s lint --prefix <package folder> -- <files>');
    assert.isTrue(Option.isNone(rootLintRefusal(['/usr/local/bin/node', '/repo/node_modules/vite-plus/bin/vp', 'fmt'])));
  });

  it('accepts a process that only loads the configuration', () => {
    assert.isTrue(Option.isNone(wrapperMissing(['/usr/local/bin/node', '/repo/node_modules/vitest/vitest.mjs', 'run'], undefined)));
    assert.isTrue(Option.isNone(wrapperMissing(['/usr/local/bin/node'], undefined)));
  });
});
