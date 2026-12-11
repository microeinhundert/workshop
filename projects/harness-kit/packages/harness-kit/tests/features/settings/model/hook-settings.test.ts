import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option, pipe, String } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { hookCommand, pluginTarget, PROJECT_TARGET, syncHooks } from '#src/features/settings/model/hook-settings.ts';

/**
 * A stand-in Policy for the given events and tools, which only says where it runs.
 */
const policyFor = (events: readonly HookEvent[], tools: Option.Option<readonly string[]>): Policy => {
  return {
    events,
    failMode: 'open',
    id: PolicyIdSchema.make('stand-in'),
    run: () => {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    },
    timeout: Duration.seconds(1),
    ...Option.match(tools, {
      onNone: Function.constant({}),
      onSome: (names) => {
        return {
          tools: names,
        };
      },
    }),
  };
};

/**
 * The command a project's settings run for the given event.
 */
const projectCommand = (event: HookEvent) => {
  return hookCommand(PROJECT_TARGET, event);
};

/**
 * A hook entry of another tool, which sync keeps.
 */
const FOREIGN_GROUP = {
  hooks: [
    {
      command: 'echo other',
      type: 'command',
    },
  ],
  matcher: 'Write',
};

describe('Hook settings', () => {
  it('runs the bundled bin of the project for the event with the Node options, failing closed when it cannot start, and only notes a bin that is not built', () => {
    assert.strictEqual(
      projectCommand('UserPromptSubmit'),
      '[ -f "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" ] || { echo "harness-kit is not built, so its hooks do not run: install the dependencies with npm ci --prefix $CLAUDE_PROJECT_DIR."; exit 0; }; node --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" hook UserPromptSubmit || exit 2',
    );
  });

  it('runs a Node program that lets only the restoring commands through before a tool call when the bin is not built, failing closed when Node cannot start', () => {
    const command = projectCommand('PreToolUse');

    assert.isTrue(pipe(command, String.startsWith(`[ -f "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" ] || { node -e 'let input="";`)));
    assert.isTrue(
      pipe(
        command,
        String.endsWith(
          `' "npm ci" "npm" "@microeinhundert/harness-kit" "node_modules/@microeinhundert/harness-kit" "" "--prefix" "$CLAUDE_PROJECT_DIR" || exit 2; exit 0; }; node --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" hook PreToolUse || exit 2`,
        ),
      ),
    );
    assert.include(command, 'harness-kit is not built, so its guards cannot judge this call');
  });

  it("passes the plugin's folder to a plugin's blocked tool call, as where it is told to install", () => {
    const command = hookCommand(pluginTarget('harness.config.ts'), 'PreToolUse');

    assert.include(command, `"\${CLAUDE_PLUGIN_ROOT}/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" ] || { node -e 'let input="";`);
    assert.include(command, `"node_modules/@microeinhundert/harness-kit" "" "\${CLAUDE_PLUGIN_ROOT}" || exit 2`);
    assert.notInclude(command, 'from the project root');
  });

  it('runs the configured runtime of every entry, quoted so the shell expands its variable, after a test that it exists', () => {
    const target = {
      ...PROJECT_TARGET,
      runtime: '$HOME/.harness/node/bin/node',
    };

    const stop = hookCommand(target, 'Stop');
    const guard = hookCommand(target, 'PreToolUse');

    assert.strictEqual(
      stop,
      '[ -x "$HOME/.harness/node/bin/node" ] || { echo "harness-kit cannot run its hooks: its Node runtime $HOME/.harness/node/bin/node is missing, so install it, then run npm ci --prefix $CLAUDE_PROJECT_DIR."; exit 0; }; [ -f "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" ] || { echo "harness-kit is not built, so its hooks do not run: install the dependencies with npm ci --prefix $CLAUDE_PROJECT_DIR."; exit 0; }; "$HOME/.harness/node/bin/node" --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" hook Stop || exit 2',
    );
    assert.include(
      guard,
      '[ -x "$HOME/.harness/node/bin/node" ] || { echo "harness-kit cannot run its guards: its Node runtime $HOME/.harness/node/bin/node is missing, so install it, then run npm ci --prefix $CLAUDE_PROJECT_DIR; this call is blocked." >&2; exit 2; };',
    );
    assert.include(guard, `{ "$HOME/.harness/node/bin/node" -e 'let input="";`);
    assert.isTrue(pipe(guard, String.endsWith('; "$HOME/.harness/node/bin/node" --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" hook PreToolUse || exit 2')));
  });

  it('writes the bare node, without a test, when no runtime is configured', () => {
    assert.notInclude(projectCommand('PreToolUse'), 'Node runtime');
    assert.strictEqual(PROJECT_TARGET.runtime, 'node');
  });

  it("passes a plugin's configuration through --config from the plugin's root", () => {
    assert.strictEqual(
      hookCommand(pluginTarget('harness.config.ts'), 'Stop'),
      `[ -f "\${CLAUDE_PLUGIN_ROOT}/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" ] || { echo "harness-kit is not built, so its hooks do not run: install the dependencies with npm ci --prefix \${CLAUDE_PLUGIN_ROOT}."; exit 0; }; node --min-semi-space-size=16 "\${CLAUDE_PLUGIN_ROOT}/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" hook Stop --config "\${CLAUDE_PLUGIN_ROOT}/harness.config.ts" || exit 2`,
    );
  });

  it('writes an entry for each event with an active Policy and none for the others', () => {
    const synced = syncHooks({}, PROJECT_TARGET, [policyFor(['SessionStart', 'Stop'], Option.none())]);

    assert.deepStrictEqual(synced, {
      hooks: {
        SessionStart: [
          {
            hooks: [
              {
                command: projectCommand('SessionStart'),
                timeout: 60,
                type: 'command',
              },
            ],
          },
        ],
        Stop: [
          {
            hooks: [
              {
                command: projectCommand('Stop'),
                timeout: 11,
                type: 'command',
              },
            ],
          },
        ],
      },
    });
  });

  it('gives each entry a timeout of 10 s more than the longest Policy of its event, and at least 60 s at a session start and 10 s elsewhere', () => {
    const slow: Policy = {
      ...policyFor(['Stop'], Option.none()),
      timeout: Duration.minutes(5),
    };

    const longPreToolUse: Policy = {
      ...policyFor(['PreToolUse'], Option.none()),
      timeout: Duration.millis(10_500),
    };

    const synced = syncHooks({}, PROJECT_TARGET, [policyFor(['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'SubagentStop'], Option.none()), slow, longPreToolUse]);

    const events: readonly HookEvent[] = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop', 'SubagentStop'];

    assert.deepStrictEqual(
      Array.map(events, (event) => {
        return synced.hooks?.[event]?.[0]?.hooks[0]?.timeout;
      }),
      [60, 11, 21, 11, 310, 11],
    );
  });

  it('matches only the tools of the Policies of a tool event, a prefix as a pattern', () => {
    const synced = syncHooks({}, PROJECT_TARGET, [policyFor(['PreToolUse'], Option.some(['Bash', 'mcp__tracker__*'])), policyFor(['PreToolUse'], Option.some(['Bash', 'Edit']))]);

    assert.deepNestedPropertyVal(synced, 'hooks.PreToolUse[0].matcher', 'Bash|Edit|mcp__tracker__.*');
  });

  it('matches a * anywhere in a tool name as any run of characters', () => {
    const synced = syncHooks({}, PROJECT_TARGET, [policyFor(['PreToolUse'], Option.some(['mcp__*__createIssue', '*__editIssue', 'mcp__tracker__*']))]);

    assert.deepNestedPropertyVal(synced, 'hooks.PreToolUse[0].matcher', '.*__editIssue|mcp__.*__createIssue|mcp__tracker__.*');
  });

  it('lets a tool only fail-open Policies name through the guard of a bin that is not built', () => {
    const closed: Policy = {
      ...policyFor(['PreToolUse'], Option.some(['Bash', 'mcp__tracker__*'])),
      failMode: 'closed',
    };

    const synced = syncHooks({}, PROJECT_TARGET, [closed, policyFor(['PreToolUse'], Option.some(['mcp__codegraph__codegraph_explore', 'mcp__tracker__create', 'Bash']))]);

    assert.deepNestedPropertyVal(synced, 'hooks.PreToolUse[0].hooks[0].command', hookCommand(PROJECT_TARGET, 'PreToolUse', ['mcp__codegraph__codegraph_explore']));
    assert.include(hookCommand(PROJECT_TARGET, 'PreToolUse', ['mcp__codegraph__codegraph_explore']), `"node_modules/@microeinhundert/harness-kit" "mcp__codegraph__codegraph_explore" "--prefix" "$CLAUDE_PROJECT_DIR" || exit 2`);
  });

  it('lets no tool through the guard of a bin that is not built when a fail-closed Policy runs for every tool', () => {
    const closed: Policy = {
      ...policyFor(['PreToolUse'], Option.none()),
      failMode: 'closed',
    };

    const synced = syncHooks({}, PROJECT_TARGET, [closed, policyFor(['PreToolUse'], Option.some(['mcp__codegraph__codegraph_explore']))]);

    assert.deepNestedPropertyVal(synced, 'hooks.PreToolUse[0].hooks[0].command', projectCommand('PreToolUse'));
  });

  it('matches every tool when one Policy of the event names no tools', () => {
    const synced = syncHooks({}, PROJECT_TARGET, [policyFor(['PostToolUse'], Option.some(['Edit'])), policyFor(['PostToolUse'], Option.none())]);

    assert.notNestedProperty(synced, 'hooks.PostToolUse[0].matcher');
  });

  it('keeps every other setting and the entries of other tools, its own entry in its place', () => {
    const settings = {
      hooks: {
        PreToolUse: [
          {
            hooks: [
              {
                command: projectCommand('PreToolUse'),
                timeout: 11,
                type: 'command',
              },
            ],
            matcher: 'Bash',
          },
          FOREIGN_GROUP,
        ],
      },
      permissions: {
        allow: ['Bash(git status)'],
      },
    };

    assert.deepStrictEqual(syncHooks(settings, PROJECT_TARGET, [policyFor(['PreToolUse'], Option.some(['Bash']))]), settings);
  });

  it('removes its entries of events without an active Policy, and an event left without entries', () => {
    const settings = {
      hooks: {
        Stop: [
          {
            hooks: [
              {
                command: projectCommand('Stop'),
                timeout: 11,
                type: 'command',
              },
              {
                command: 'echo other',
                type: 'command',
              },
            ],
          },
        ],
        UserPromptSubmit: [
          {
            hooks: [
              {
                command: projectCommand('UserPromptSubmit'),
                type: 'command',
              },
            ],
          },
        ],
      },
    };

    assert.deepStrictEqual(syncHooks(settings, PROJECT_TARGET, []), {
      hooks: {
        Stop: [
          {
            hooks: [
              {
                command: 'echo other',
                type: 'command',
              },
            ],
          },
        ],
      },
    });
  });

  it('leaves settings without hooks alone when no Policy is active', () => {
    assert.deepStrictEqual(
      syncHooks(
        {
          model: 'stand-in',
        },
        PROJECT_TARGET,
        [],
      ),
      {
        model: 'stand-in',
      },
    );
  });
});
