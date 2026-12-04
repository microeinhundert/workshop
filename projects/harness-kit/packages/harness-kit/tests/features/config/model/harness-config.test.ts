import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Exit, Schema } from 'effect';

import { ConfigEntrySchema, HarnessConfigSchema } from '#src/features/config/model/harness-config.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';

/**
 * Decodes a configuration entry, as the configuration's load does.
 */
const decodeEntry = Schema.decodeUnknownExit(ConfigEntrySchema);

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
    assert.isTrue(Exit.isFailure(infinite));
    assert.include(String(infinite), 'a finite duration');
  });

  it('takes a hookRuntime that is an absolute path or starts with a variable and refuses one the shell would run or split', () => {
    const accepted = Array.map(['/opt/node/bin/node', '$HOME/node/bin/node', `\${CLAUDE_PLUGIN_ROOT}/node/bin/node`], decodeRuntime);
    const refused = Array.map(['node', './node', '$(rm -rf x)/node', '$HOME/$(id)/node', '/opt/my node', '/opt/"node', '/opt/`id`'], decodeRuntime);

    assert.isTrue(Array.every(accepted, Exit.isSuccess));
    assert.isTrue(Array.every(refused, Exit.isFailure));
  });
});
