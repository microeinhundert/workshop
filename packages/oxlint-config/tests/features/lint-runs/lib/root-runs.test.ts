import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { ROOT_FORMAT_MESSAGE, ROOT_LINT_MESSAGE, rootFormatRefusal, rootLintRefusal } from '#src/features/lint-runs/lib/root-runs.ts';

/**
 * The repository root the configuration sits in.
 */
const ROOT = '/repo';

/**
 * The command line of the oxfmt that `vp fmt` starts, with the given arguments.
 */
const oxfmt = (...args: readonly string[]): readonly string[] => {
  return ['/usr/local/bin/node', '/repo/node_modules/oxfmt/bin/oxfmt', ...args];
};

describe('runs from the repository root', () => {
  it('stops an Oxlint run, naming the command that lints from the package, and lets every other process read the root configuration', () => {
    assert.deepStrictEqual(rootLintRefusal(['/usr/local/bin/node', '/repo/node_modules/oxlint/bin/oxlint', 'src/index.ts']), Option.some(ROOT_LINT_MESSAGE));
    assert.include(ROOT_LINT_MESSAGE, 'npm run -s lint --prefix <package folder> -- <files>');
    assert.isTrue(Option.isNone(rootLintRefusal(['/usr/local/bin/node', '/repo/node_modules/vite-plus/bin/vp', 'fmt'])));
  });

  it('stops a format run from the repository root that names no path, which would rewrite the whole workspace', () => {
    assert.deepStrictEqual(rootFormatRefusal(oxfmt(), ROOT, ROOT), Option.some(ROOT_FORMAT_MESSAGE));
    assert.deepStrictEqual(rootFormatRefusal(oxfmt('--check'), ROOT, ROOT), Option.some(ROOT_FORMAT_MESSAGE));
    assert.deepStrictEqual(rootFormatRefusal(['node', String.raw`C:\repo\node_modules\oxfmt\bin\oxfmt`], ROOT, ROOT), Option.some(ROOT_FORMAT_MESSAGE));
  });

  it('names the command that formats given files', () => {
    assert.include(ROOT_FORMAT_MESSAGE, 'npx vp fmt <files>');
    assert.include(ROOT_FORMAT_MESSAGE, 'npm run fmt');
  });

  it('lets a run with paths, a package’s own run and every other process through', () => {
    assert.isTrue(Option.isNone(rootFormatRefusal(oxfmt('AGENTS.md'), ROOT, ROOT)));
    assert.isTrue(Option.isNone(rootFormatRefusal(oxfmt('--check', '.', '!packages/**'), ROOT, ROOT)));
    assert.isTrue(Option.isNone(rootFormatRefusal(oxfmt('--check'), '/repo/packages/kit', ROOT)));
    assert.isTrue(Option.isNone(rootFormatRefusal(['/usr/local/bin/node', '/repo/node_modules/oxlint/bin/oxlint'], ROOT, ROOT)));
  });
});
