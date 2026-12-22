import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBin, runBundledBinWithBrokenStdin } from '#tests/helpers/bundled-bin.ts';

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

  it.effect('never blocks a session start, printing why it could not check it as context', () => {
    return Effect.gen(function* () {
      const run = yield* runBundledBin(['hook', 'SessionStart'], Effect.succeed('not json'));

      assert.deepStrictEqual(
        [run.exitCode, run.stdout],
        [0, 'harness-kit could not check the session start: HookInputInvalid: The hook could not read its Claude Code payload: its input is not JSON with a known hook_event_name (Expected a valid JSON string)\n'],
      );
    });
  });

  it.effect('tells Claude Code why it blocks on standard error', () => {
    return Effect.gen(function* () {
      const run = yield* runBundledBin(['hook', 'PreToolUse'], hookPayload('Stop'));

      assert.include(run.stderr, 'it was sent for Stop, but the hook is configured for PreToolUse');
    });
  });

  it.effect.each([
    {
      case: 'a refusal of a payload sent for another event',
      input: hookPayload('Stop'),
    },
    {
      case: 'an allowed call',
      input: hookPayload('PreToolUse'),
    },
  ])('answers $case the same without its command line as through it', ({ input }) => {
    return Effect.gen(function* () {
      // `--log-level` is a flag only the command line reads, so it answers this call itself.
      const direct = yield* runBundledBin(['hook', 'PreToolUse'], input);
      const throughCommandLine = yield* runBundledBin(['hook', 'PreToolUse', '--log-level', 'info'], input);

      assert.deepStrictEqual([direct.exitCode, direct.stdout, direct.stderr], [throughCommandLine.exitCode, throughCommandLine.stdout, throughCommandLine.stderr]);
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
