import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { runBundledBin, runBundledBinWithBrokenStdin } from '#tests/helpers/bundled-bin.ts';
import { hookPayload } from '#tests/helpers/harness-kit-run.ts';

layer(NodeServices.layer)('Bundled bin', (it) => {
  it.effect('exits with 0 when it answers a hook', () => {
    return Effect.gen(function* () {
      const run = yield* runBundledBin(['hook', 'PreToolUse'], hookPayload('PreToolUse'));

      assert.strictEqual(run.exitCode, 0);
    });
  });

  it.effect.each([
    {
      args: ['hook', 'PreToolUse'],
      case: 'a payload it cannot read',
      input: Effect.succeed('not json'),
    },
    {
      args: ['unknown'],
      case: 'a subcommand it does not have',
      input: hookPayload('PreToolUse'),
    },
    {
      args: [],
      case: 'no subcommand',
      input: hookPayload('PreToolUse'),
    },
  ])('exits with 2 for $case', ({ args, input }) => {
    return Effect.gen(function* () {
      const run = yield* runBundledBin(args, input);

      assert.strictEqual(run.exitCode, 2);
    });
  });

  it.effect('tells Claude Code why it blocks on standard error', () => {
    return Effect.gen(function* () {
      const run = yield* runBundledBin(['hook', 'PreToolUse'], hookPayload('Stop'));

      assert.include(run.stderr, 'it was sent for Stop, but the hook is configured for PreToolUse');
    });
  });

  it.effect('reports a defect on standard error and blocks', () => {
    return Effect.gen(function* () {
      const run = yield* runBundledBinWithBrokenStdin(['hook', 'PreToolUse'], hookPayload('PreToolUse'));

      assert.deepStrictEqual([run.exitCode, run.stdout], [2, '']);
      assert.include(run.stderr, 'stdin unavailable');
    });
  });
});
