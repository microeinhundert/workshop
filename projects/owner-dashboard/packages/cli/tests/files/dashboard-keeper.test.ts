import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Path, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long the program may take: it starts Node at most once, which takes a third of a second.
 */
const DEADLINE = Duration.seconds(4);

/**
 * How long a case may take that runs the program up to three times, one after another.
 */
const TURN_TIMEOUT = Duration.seconds(15);

/**
 * What the harness asks at the end of a turn.
 */
const AT_TURN_END = '{"protocol":1,"input":{"hook_event_name":"Stop","session_id":"baker"}}';

/**
 * What the harness asks after a call that wrote to the log.
 */
const STORED =
  '{"protocol":1,"input":{"hook_event_name":"PostToolUse","session_id":"baker","tool_use_id":"two","tool_name":"mcp__artifacts__db_write","tool_input":{"slug":"00000000-0000-4000-8000-000000000001","ops":[{"op":"set","path":"log/closed","data":{}}]}}}';

/**
 * What the harness asks after a command that closes an issue.
 */
const CLOSED = '{"protocol":1,"input":{"hook_event_name":"PostToolUse","session_id":"baker","tool_use_id":"one","tool_name":"Bash","tool_input":{"command":"gh issue close 7"}}}';

/**
 * The home of somebody whose machine follows a page.
 */
const followingHome = temporaryDirectory({
  '.config/owner-dashboard/page': '00000000-0000-4000-8000-000000000001',
});

/**
 * How the program ended, for an operation, what stands on its standard input and the home it runs in.
 */
const asked = Effect.fnUntraced(function* (operation: string, input: string, home: string) {
  const path = yield* Path.Path;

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
      call: '{"protocol":1,"input":{"hook_event_name":"PostToolUse","session_id":"baker","tool_use_id":"one","tool_name":"Bash","tool_input":{"command":"gh pr create --title Oven"}}}',
      name: 'a pull request',
    },
    {
      call: CLOSED,
      name: 'an issue',
    },
    {
      call: '{"protocol":1,"input":{"hook_event_name":"PostToolUse","session_id":"baker","tool_use_id":"one","tool_name":"Bash","tool_input":{"command":"gh api repos/baker/oven/issues/7 -f state=closed"}}}',
      name: 'a call of the interface of GitHub',
    },
  ])('answers after $name', ({ call }) => {
    return Effect.gen(function* () {
      const home = yield* followingHome;
      const { stdout } = yield* asked('decide', call, home);

      assert.include(stdout, '"Context"');
    });
  });

  it.effect(
    'holds the end of a turn after such a command',
    () => {
      return Effect.gen(function* () {
        const home = yield* followingHome;

        yield* asked('decide', CLOSED, home);

        const { stdout } = yield* asked('decide', AT_TURN_END, home);

        assert.include(stdout, '"BlockStop"');
      });
    },
    Duration.toMillis(TURN_TIMEOUT),
  );

  it.effect(
    'lets the turn end once it is stored',
    () => {
      return Effect.gen(function* () {
        const home = yield* followingHome;

        yield* asked('decide', CLOSED, home);
        yield* asked('decide', STORED, home);

        const { stdout } = yield* asked('decide', AT_TURN_END, home);

        assert.include(stdout, '"Allow"');
      });
    },
    Duration.toMillis(TURN_TIMEOUT),
  );

  it.effect('says nothing after any other command', () => {
    return Effect.gen(function* () {
      const home = yield* followingHome;
      const { exitCode, stdout } = yield* asked('decide', '{"protocol":1,"input":{"hook_event_name":"PostToolUse","session_id":"baker","tool_use_id":"one","tool_name":"Bash","tool_input":{"command":"npm test"}}}', home);

      assert.strictEqual(exitCode, 0);
      assert.include(stdout, '"Allow"');
    });
  });

  it.effect('exits with 2 and says why on standard error where it cannot answer', () => {
    return Effect.gen(function* () {
      const home = yield* followingHome;
      const { exitCode, stderr, stdout } = yield* asked('decide', '{"protocol":1,"input":{"hook_event_name":"Stop"}}', home);

      assert.strictEqual(exitCode, 2);
      assert.strictEqual(stdout, '');
      assert.include(stderr, 'session_id');
    });
  });

  it.effect('says what it can do, and refuses the rest', () => {
    return Effect.gen(function* () {
      const home = yield* followingHome;
      const capabilities = yield* asked('capabilities', '', home);
      const other = yield* asked('get_issue', '{}', home);

      assert.include(capabilities.stdout, '"decide"');
      assert.strictEqual(other.exitCode, 2);
      assert.include(other.stderr, 'get_issue');
    });
  });
});
