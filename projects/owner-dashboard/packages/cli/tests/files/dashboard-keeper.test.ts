import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Path, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long the program may take: it starts Node at most once.
 */
const DEADLINE = Duration.seconds(20);

/**
 * How the program ended, for an operation and what stands on its standard input.
 */
const asked = Effect.fnUntraced(function* (operation: string, input: string) {
  const path = yield* Path.Path;

  const home = yield* temporaryDirectory({
    '.config/owner-dashboard/page': '00000000-0000-4000-8000-000000000001',
  });

  return yield* runBoundedProcess(
    ChildProcess.make(path.resolve(import.meta.dirname, '../../bin/dashboard-keeper'), [operation], {
      env: {
        HOME: home,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: Stream.encodeText(Stream.make(input)),
    }),
    DEADLINE,
  );
});

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('bin/dashboard-keeper', (it) => {
  it.effect.each([
    {
      call: '{"protocol":1,"input":{"hook_event_name":"PostToolUse","session_id":"baker","tool_use_id":"one","tool_name":"Bash","tool_input":{"command":"gh issue close 7"}}}',
      name: 'a command that the owner sees',
      says: '"Context"',
    },
    {
      call: '{"protocol":1,"input":{"hook_event_name":"PostToolUse","session_id":"baker","tool_use_id":"one","tool_name":"Bash","tool_input":{"command":"npm test"}}}',
      name: 'any other command',
      says: '"Allow"',
    },
  ])('answers after $name as a program of its own', ({ call, says }) => {
    return Effect.gen(function* () {
      const { exitCode, stdout } = yield* asked('decide', call);

      assert.strictEqual(exitCode, 0);
      assert.include(stdout, says);
    });
  });

  it.effect('exits with 2 and says why on standard error where it cannot answer', () => {
    return Effect.gen(function* () {
      const { exitCode, stderr, stdout } = yield* asked('decide', '{"protocol":1,"input":{"hook_event_name":"Stop"}}');

      assert.strictEqual(exitCode, 2);
      assert.strictEqual(stdout, '');
      assert.include(stderr, 'session_id');
    });
  });

  it.effect('says what it can do, and refuses the rest', () => {
    return Effect.gen(function* () {
      const capabilities = yield* asked('capabilities', '');
      const other = yield* asked('get_issue', '{}');

      assert.include(capabilities.stdout, '"decide"');
      assert.strictEqual(other.exitCode, 2);
      assert.include(other.stderr, 'get_issue');
    });
  });
});
