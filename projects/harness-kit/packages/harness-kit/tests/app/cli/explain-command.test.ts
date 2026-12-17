import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, pipe, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';
import { sessionTouches } from '#src/features/session/lib/touches.ts';
import { hookPayloadOf, postToolUseEdit, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { configProject, inProject } from '#tests/helpers/config-files.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration with two Policies on Bash before a tool call, one that denies `git push` and one that adds context,
 * and one on every stop.
 */
const EXPLAINED_CONFIG = unindent`
  import { DecisionSchema, defineConfig, type HookInput } from '@microeinhundert/harness-kit';
  import { Duration, Effect, Option } from '@microeinhundert/harness-kit/effect';

  const pushes = (input: HookInput): boolean => {
    return input._tag === 'PreToolUse' && Option.exists(input.toolInput.command, (command) => command.startsWith('git push'));
  };

  export default defineConfig({
    policies: [
      {
        events: ['PreToolUse'],
        failMode: 'closed',
        id: 'no-push',
        run: (input: HookInput) => {
          if (pushes(input)) {
            return Effect.succeed(DecisionSchema.cases.Deny.make({ fix: 'Open a pull request instead.', reason: 'Pushing is not allowed here.' }));
          }

          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        timeout: Duration.seconds(1),
        tools: ['Bash'],
      },
      {
        events: ['PreToolUse'],
        failMode: 'open',
        id: 'release-notes',
        run: () => Effect.succeed(DecisionSchema.cases.Context.make({ text: 'Mind the release freeze.' })),
        timeout: Duration.seconds(1),
      },
      {
        events: ['Stop'],
        failMode: 'open',
        id: 'stop-check',
        run: () => Effect.succeed(DecisionSchema.cases.Allow.make({})),
        timeout: Duration.seconds(1),
      },
    ],
  });
`;

/**
 * A configuration whose catalog lists the repository as a project of the kind `tool`, with a Policy limited to that
 * kind and one limited to the kind `app`.
 */
const KINDS_CONFIG = unindent`
  import { DecisionSchema, defineConfig } from '@microeinhundert/harness-kit';
  import { Duration, Effect } from '@microeinhundert/harness-kit/effect';

  const policy = (id: string, projectKind: string) => {
    return {
      events: ['PreToolUse'],
      failMode: 'open',
      id,
      projectKind,
      run: () => Effect.succeed(DecisionSchema.cases.Allow.make({})),
      timeout: Duration.seconds(1),
    } as const;
  };

  export default defineConfig({
    policies: [policy('for-tools', 'tool'), policy('for-apps', 'app')],
    projects: {
      identity: { explicit: 'scripts' },
      source: {
        catalog: {
          groups: { platform: { docs: { space: 'PLAT' }, notify: { channel: '#platform' }, tracker: { projects: ['PLAT'] } } },
          kinds: { app: {}, tool: { stackless: true } },
          projects: [{ group: 'platform', kind: 'tool', name: 'scripts' }],
        },
      },
    },
  });
`;

/**
 * A configuration whose one Policy writes the state entry `probe` from the session state of its context.
 */
const STATE_WRITING_CONFIG = unindent`
  import { DecisionSchema, defineConfig, type HookInput, SessionState } from '@microeinhundert/harness-kit';
  import { Duration, Effect } from '@microeinhundert/harness-kit/effect';

  export default defineConfig({
    policies: [
      {
        events: ['PreToolUse'],
        failMode: 'closed',
        id: 'probe',
        run: (input: HookInput) =>
          Effect.gen(function* () {
            const sessionState = yield* SessionState;
            yield* sessionState.write(input, 'probe', 'written');

            return DecisionSchema.cases.Allow.make({});
          }),
        timeout: Duration.seconds(1),
      },
    ],
  });
`;

/**
 * The state entry `probe` of the call's session in the given project.
 */
const readProbe = Effect.fn('readProbe')(function* (call: SessionCall, root: string) {
  const sessionState = yield* SessionState;

  return yield* sessionState.read(call, 'probe').pipe(inProject(root));
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Explain command', (it) => {
  it.effect('prints each Policy that runs with its decision and timing, the Policies that do not run, and the merged answer', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* runHarnessKit(['explain'], hookPayloadOf(preToolUse('git push origin main'))).pipe(inProject(root));

      const lines = yield* TestConsole.logLines;

      // The Policies on by default look at the file system, so their timings vary.
      const printed = Array.map(lines, (line) => {
        return pipe(globalThis.String(line), String.replace(/\(\d+ ms\)/u, '(n ms)'));
      });

      assert.deepStrictEqual(printed, [
        'PreToolUse of Bash in session session-1',
        '- no-push denies (n ms): Pushing is not allowed here.\nFix: Open a pull request instead.',
        '- release-notes adds context (n ms): Mind the release freeze.',
        '- self-protection allows (n ms)',
        '- hook-bypass allows (n ms)',
        'Not run: stop-check',
        'The hook exits with 2 and writes to standard error:\nPushing is not allowed here.\nFix: Open a pull request instead.',
      ]);
    });
  });

  it.effect('says why an entry with a projectKind ran or was skipped by its kind', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': KINDS_CONFIG,
      });

      yield* runHarnessKit(['explain'], hookPayloadOf(preToolUse('git status'))).pipe(inProject(root));

      const lines = yield* TestConsole.logLines;
      const printed = globalThis.String(lines);

      assert.include(printed, 'Project kind: for-tools ran: the repository is of kind tool, which projectKind tool names');
      assert.include(printed, 'Project kind: for-apps skipped: the repository is of kind tool, not app');
    });
  });

  it.effect('prints what the hook writes to standard output when it lets the call through', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* runHarnessKit(['explain'], hookPayloadOf(preToolUse('git status'))).pipe(inProject(root));

      const lines = yield* TestConsole.logLines;
      assert.include(lines, '- no-push allows (0 ms)');
      assert.include(globalThis.String(lines), 'The hook exits with 0 and writes to standard output:\n{"hookSpecificOutput"');
    });
  });

  it.effect('has no side effects and hides the internal Policies of the kit: an edit it explains records no Touch and lists no touches', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* writeFiles(root, {
        '.git/HEAD': 'ref: refs/heads/main\n',
      });

      const edit = {
        ...postToolUseEdit(`${root}/harness.config.ts`),
        cwd: root,
      };

      yield* runHarnessKit(['explain'], hookPayloadOf(edit)).pipe(inProject(root));

      const touches = yield* sessionTouches(edit).pipe(inProject(root));
      const printed = yield* TestConsole.logLines;
      assert.notInclude(globalThis.String(printed), 'touches');
      assert.deepStrictEqual(touches, []);
    });
  });

  it.effect('refuses a payload it cannot read, naming the problem', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': EXPLAINED_CONFIG,
      });

      yield* runHarnessKit(['explain'], Effect.succeed('not json')).pipe(inProject(root), Effect.flip);

      const errors = yield* TestConsole.errorLines;
      assert.include(globalThis.String(errors), 'not JSON with a known hook_event_name');
    });
  });

  it.effect('answers an unresolved command under the configured mode, says the mode let it through, and logs nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* configProject({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'harness.config.json': {
          policies: [],
          unresolvedCommands: {
            log: {
              file: 'unresolved.jsonl',
            },
            mode: 'allow',
          },
        },
      });

      const call = {
        ...preToolUse('echo x > "$(cat target.txt)"'),
        cwd: root,
      };

      yield* runHarnessKit(['explain'], hookPayloadOf(call)).pipe(inProject(root));

      const lines = yield* TestConsole.logLines;
      const printed = globalThis.String(lines);
      const logged = yield* fileSystem.exists(path.join(root, 'unresolved.jsonl'));

      assert.include(printed, '- self-protection asks');
      assert.include(printed, 'Unresolved: allowed by `unresolvedCommands.mode`, so the hook does not ask about `> $(cat target.txt)`');
      assert.include(printed, 'The hook exits with 0 and writes nothing.');
      assert.isFalse(logged);
    });
  });

  it.effect('builds every Policy on a state that writes nothing: a configured Policy that writes state writes nothing', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'harness.config.ts': STATE_WRITING_CONFIG,
      });

      const call = {
        ...preToolUse('git status'),
        cwd: root,
      };

      yield* runHarnessKit(['explain'], hookPayloadOf(call)).pipe(inProject(root));
      const explained = yield* readProbe(call, root);
      yield* runBundledBinIn(root, ['hook', 'PreToolUse'], hookPayloadOf(call));
      const hooked = yield* readProbe(call, root);

      assert.deepStrictEqual([explained, hooked], [Option.none(), Option.some('written')]);
    });
  });
});
