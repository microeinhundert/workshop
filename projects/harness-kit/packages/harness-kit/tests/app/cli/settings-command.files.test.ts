import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Path, pipe, Record, Schema, String } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type HookBin, hookCommand, type HookTarget, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import { configProject, rewriteConfig } from '#tests/helpers/config-files.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, GUARD_CONFIG, harnessKitIn, hooksIn } from '#tests/helpers/settings-project.ts';

/**
 * A string as JSON text, quoted and escaped.
 */
const encodeJsonString = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/**
 * The events whose entries of harness-kit the key order test names by placeholder.
 */
const HOOK_EVENTS: readonly HookEvent[] = ['Stop', 'PreToolUse', 'PostToolUse'];

/**
 * The project's hook entries running the given bin, absolute or relative to the project.
 */
const runningBin = (bin: HookBin): HookTarget => {
  return {
    ...PROJECT_TARGET,
    bin,
  };
};

/**
 * A settings file whose keys are in no sorted order, with a stale entry of harness-kit on `Stop` written with its
 * handler's `type` first, and an entry of another tool on `PreToolUse` written with its `matcher` first.
 */
const UNSORTED_SETTINGS = unindent`
  {
    "permissions": {
      "allow": ["Bash(git status)"]
    },
    "hooks": {
      "Stop": [
        {
          "hooks": [
            {
              "type": "command",
              "command": "node \\"$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs\\" hook Stop"
            }
          ]
        }
      ],
      "PreToolUse": [
        {
          "matcher": "Write",
          "hooks": [
            {
              "type": "command",
              "command": "echo other",
              "timeout": 5
            }
          ]
        }
      ]
    },
    "env": {
      "DEBUG": "1"
    }
  }
`;

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Settings command files', (it) => {
  it.effect("writes the git toplevel's .claude/settings.json when run from a subfolder", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* configProject({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'apps/site/package.json': '{}',
        'harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(path.join(root, 'apps', 'site'), ['settings', 'sync']);

      const hooks = yield* hooksIn(root, '.claude/settings.json');
      const nested = yield* fileSystem.exists(path.join(root, 'apps', 'site', '.claude'));
      assert.sameMembers(Record.keys(hooks), ['PreToolUse', 'PostToolUse', 'Stop']);
      assert.isFalse(nested);
    });
  });

  it.effect("writes a nested worktree's own .claude/settings.json when run from a subfolder of it", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* configProject({
        '.git/HEAD': 'ref: refs/heads/main\n',
        '.git/worktrees/feature/HEAD': 'ref: refs/heads/feature\n',
        '.worktrees/feature/.git': 'gitdir: ../../.git/worktrees/feature\n',
        '.worktrees/feature/harness.config.ts': GUARD_CONFIG,
        '.worktrees/feature/src/index.ts': '',
      });

      const worktree = path.join(root, '.worktrees', 'feature');

      yield* harnessKitIn(path.join(worktree, 'src'), ['settings', 'sync']);

      const hooks = yield* hooksIn(worktree, '.claude/settings.json');
      const outer = yield* fileSystem.exists(path.join(root, '.claude'));
      assert.sameMembers(Record.keys(hooks), ['PreToolUse', 'PostToolUse', 'Stop']);
      assert.isFalse(outer);
    });
  });

  it.effect('keeps the key order of .claude/settings.json and changes only the entries harness-kit owns', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* configProject({
        '.claude/settings.json': UNSORTED_SETTINGS,
        'harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);

      const written = yield* fileSystem.readFileString(path.join(root, '.claude', 'settings.json'));

      const commands = yield* Effect.forEach(
        HOOK_EVENTS,
        (event) => {
          return Effect.map(encodeJsonString(hookCommand(PROJECT_TARGET, event)), (command) => {
            const named: readonly [string, string] = [command, `"<${event}>"`];

            return named;
          });
        },
        {
          concurrency: 1,
        },
      );

      const text = Array.reduce(commands, written, (current, [command, name]) => {
        return pipe(current, String.replaceAll(command, name));
      });

      assert.strictEqual(
        text,
        unindent`
          {
            "permissions": {
              "allow": [
                "Bash(git status)"
              ],
              "deny": [
                "Edit(/harness.config.ts)",
                "Edit(/.claude/settings.json)",
                "Edit(/.claude/settings.local.json)",
                "Edit(/.git/harness-kit/**)"
              ]
            },
            "hooks": {
              "Stop": [
                {
                  "hooks": [
                    {
                      "type": "command",
                      "command": "<Stop>",
                      "timeout": 11
                    }
                  ]
                }
              ],
              "PreToolUse": [
                {
                  "matcher": "Write",
                  "hooks": [
                    {
                      "type": "command",
                      "command": "echo other",
                      "timeout": 5
                    }
                  ]
                },
                {
                  "hooks": [
                    {
                      "command": "<PreToolUse>",
                      "type": "command",
                      "timeout": 11
                    }
                  ],
                  "matcher": "Bash"
                }
              ],
              "PostToolUse": [
                {
                  "hooks": [
                    {
                      "command": "<PostToolUse>",
                      "type": "command",
                      "timeout": 12
                    }
                  ],
                  "matcher": "Bash|Edit|MultiEdit|NotebookEdit|Write"
                }
              ]
            },
            "env": {
              "DEBUG": "1"
            }
          }

        `,
      );
    });
  });

  it.effect('runs the bin the configuration names with hookBin, which the check compares against, replacing the entries of another bin', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.json': {
          hookBin: 'tools/harness-kit/cli.mjs',
          policies: [],
        },
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);
      const relative = yield* hooksIn(root, '.claude/settings.json');

      yield* rewriteConfig(root, {
        'harness.config.json': {
          hookBin: '/opt/harness-kit/cli.mjs',
          policies: [],
        },
      });

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));
      yield* harnessKitIn(root, ['settings', 'sync']);
      const absolute = yield* hooksIn(root, '.claude/settings.json');

      const relativeCounts = Record.map(relative, Array.length);
      const absoluteCounts = Record.map(absolute, Array.length);

      assert.deepNestedPropertyVal(
        relative,
        'PostToolUse[0].hooks[0].command',
        hookCommand(
          runningBin({
            absolute: false,
            path: 'tools/harness-kit/cli.mjs',
          }),
          'PostToolUse',
        ),
      );
      assert.include(message, 'has an entry of harness-kit that differs from the one the configuration needs');
      assert.deepNestedPropertyVal(
        absolute,
        'PostToolUse[0].hooks[0].command',
        hookCommand(
          runningBin({
            absolute: true,
            path: '/opt/harness-kit/cli.mjs',
          }),
          'PostToolUse',
        ),
      );
      assert.include(absolute.PostToolUse?.[0]?.hooks[0]?.command, '[ -f "/opt/harness-kit/cli.mjs" ]');
      assert.deepStrictEqual(absoluteCounts, relativeCounts);
      assert.isTrue(
        Array.every(Record.values(absoluteCounts), (count) => {
          return count === 1;
        }),
      );
    });
  });
});
