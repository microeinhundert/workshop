import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Exit, Function, Option, Schema, Struct } from 'effect';

import { ConfigEntrySchema, HarnessConfigSchema } from '#src/features/config/model/harness-config.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';

/**
 * Decodes a configuration entry, as the configuration's load does.
 */
const decodeEntry = Schema.decodeUnknownExit(ConfigEntrySchema);

/**
 * The tag of the typed failure a decoding ended with, if it failed with one.
 */
const failureTag = (exit: Exit.Exit<unknown, Schema.SchemaError>) => {
  return Option.map(Exit.findErrorOption(exit), Struct.get('_tag'));
};

/**
 * Decodes a configuration that sets the given `hookRuntime`.
 */
const decodeRuntime = (hookRuntime: string) => {
  return Schema.decodeExit(HarnessConfigSchema)({
    hookRuntime,
    policies: [],
  });
};

/**
 * Decodes a configuration that sets the given `permissions`.
 */
const decodePermissions = (permissions: Schema.Json) => {
  return Schema.decodeUnknownExit(HarnessConfigSchema)({
    permissions,
    policies: [],
  });
};

/**
 * Decodes a configuration that sets the given `sandbox`.
 */
const decodeSandbox = (sandbox: Schema.Json) => {
  return Schema.decodeUnknownExit(HarnessConfigSchema)({
    policies: [],
    sandbox,
  });
};

/**
 * A Policy written in code with the given timeout.
 */
const codePolicy = (timeout: Duration.Duration) => {
  return {
    events: ['PreToolUse'],
    failMode: 'closed',
    id: 'code',
    run: () => {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    },
    timeout,
  };
};

describe('Harness configuration', () => {
  it('takes a Policy written in code with a finite timeout and refuses one without an end, which no hook entry can wait for', () => {
    const finite = Duration.minutes(5).pipe(codePolicy, decodeEntry);
    const infinite = Duration.infinity.pipe(codePolicy, decodeEntry);

    assert.isTrue(Exit.isSuccess(finite));
    assert.deepStrictEqual(failureTag(infinite), Option.some('SchemaError'));
    assert.include(String(infinite), 'a finite duration');
  });

  it('takes a hookRuntime that is an absolute path or starts with a variable and refuses one the shell would run or split', () => {
    const accepted = Array.map(['/opt/node/bin/node', '$HOME/node/bin/node', `\${CLAUDE_PLUGIN_ROOT}/node/bin/node`], decodeRuntime);
    const refused = Array.map(['node', './node', '$(rm -rf x)/node', '$HOME/$(id)/node', '/opt/my node', '/opt/"node', '/opt/`id`'], decodeRuntime);

    assert.isTrue(Array.every(accepted, Exit.isSuccess));
    assert.deepStrictEqual(Array.map(refused, failureTag), Array.map(refused, Function.constant(Option.some('SchemaError'))));
  });

  it('takes permission rules as Claude Code writes them, a tool alone or with a specifier, and refuses any other text', () => {
    const accepted = Array.map(
      [
        {},
        {
          deny: ['Bash(git push --force*)', 'Edit(/tests/acceptance/**)', 'WebFetch', 'mcp__tracker__create'],
        },
        {
          ask: ['Bash(npm publish*)'],
        },
      ],
      decodePermissions,
    );

    const refused = Array.map(
      [
        {
          deny: [''],
        },
        {
          deny: ['git push --force'],
        },
        {
          ask: ['Bash()'],
        },
      ],
      decodePermissions,
    );

    assert.isTrue(Array.every(accepted, Exit.isSuccess));
    assert.deepStrictEqual(Array.map(refused, failureTag), Array.map(refused, Function.constant(Option.some('SchemaError'))));
  });

  it('takes a sandbox as Claude Code reads it, any JSON object, and refuses anything else', () => {
    const accepted = decodeSandbox({
      allowUnsandboxedCommands: false,
      enabled: true,
      filesystem: {
        denyRead: ['~/.aws'],
      },
    });

    assert.isTrue(Exit.isSuccess(accepted));
    assert.deepStrictEqual(failureTag(decodeSandbox(true)), Option.some('SchemaError'));
  });
});
