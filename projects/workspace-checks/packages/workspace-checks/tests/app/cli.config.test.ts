import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, String } from 'effect';

import { binRepository, runBin } from '#tests/helpers/bundled-bin.ts';

/**
 * A `broken-link` entry that skips the given paths.
 */
const linksSkipping = (skip: readonly string[]) => {
  return {
    id: 'links',
    options: {
      skip,
    },
    use: 'broken-link',
  };
};

// Each case runs the bin in a repository of its own, so the cases run side by side.
layer(NodeServices.layer, {
  concurrent: true,
})('Bundled bin on a configuration it cannot use', (it) => {
  it.effect.each([
    {
      args: ['check'],
      case: 'an extend chain that comes back to itself',
      files: {
        'central.json': {
          checks: [],
          extend: './workspace-checks.config.json',
        },
        'workspace-checks.config.json': {
          checks: [],
          extend: './central.json',
        },
      },
      fix: 'Fix: Correct {root}/workspace-checks.config.json, then run `workspace-checks config check` until it passes.',
      message: 'The workspace-checks configuration {root}/workspace-checks.config.json is invalid: its `extend` chain comes back to itself ({root}/workspace-checks.config.json → {root}/central.json → {root}/workspace-checks.config.json).',
    },
    {
      args: ['check', '--config', 'missing.config.json'],
      case: 'a --config file that does not exist',
      files: {
        'workspace-checks.config.json': {
          checks: [],
        },
      },
      fix: 'Fix: Create {root}/missing.config.json, or give `--config` the path of an existing ',
      message: '{root}/missing.config.json that `--config` names does not exist.',
    },
    {
      args: ['check'],
      case: 'both configuration files at the root',
      files: {
        'workspace-checks.config.json': {
          checks: [],
        },
        'workspace-checks.config.ts': 'export default { checks: [] };\n',
      },
      fix: 'Fix: Remove one of them.',
      message: '{root} holds both workspace-checks.config.ts and workspace-checks.config.json, and workspace-checks cannot tell which one to use.',
    },
    {
      args: ['check'],
      case: 'an entry that loosens the one it extends',
      files: {
        'central.json': {
          checks: [linksSkipping(['vendor'])],
        },
        'workspace-checks.config.json': {
          checks: [linksSkipping(['vendor', 'docs'])],
          extend: './central.json',
        },
      },
      fix: 'Fix: Remove those changes from {root}/workspace-checks.config.json: a configuration that extends another one may only ',
      message: 'The workspace-checks configuration {root}/workspace-checks.config.json loosens the configuration it extends: Check links skips docs, which the extended entry checks.',
    },
  ])('exits with 2 on $case, naming the problem and its fix, without running a Check', ({ args, files, fix, message }) => {
    return Effect.gen(function* () {
      const root = yield* binRepository(files);
      const run = yield* runBin(root, args);
      const inRoot = String.replaceAll('{root}', root);

      assert.deepStrictEqual([run.exitCode, run.stdout], [2, '']);
      assert.include(run.stderr, inRoot(message));
      assert.include(run.stderr, inRoot(fix));
    });
  });
});
