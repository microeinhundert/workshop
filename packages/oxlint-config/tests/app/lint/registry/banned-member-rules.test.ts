import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Record, String } from 'effect';

import { bannedMemberRules } from '#src/app/lint/registry/banned-member-rules.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The members each banned-member rule bans, as the rows of its table name them.
 */
const MEMBERS = {
  'no-catch-cause': ['Effect.catchCause', 'Effect.ignoreCause', 'Channel.catchCauseIf', 'Layer.catchCause', 'Sink.catchCause', 'Stream.catchCauseFilter'],
  'no-detached-effect-run': ['Effect.runPromise', 'Effect.runSync', 'Effect.runFork', 'Stream.toAsyncIterable', 'Stream.toReadableStream'],
  'no-effect-from-result': ['Effect.fromResult'],
  'no-manual-scope-transfer': ['HttpEffect.scopeDisableClose', 'HttpEffect.scopeTransferToStream'],
  'no-predicate-is-error': ['Predicate.isError'],
  'no-reflect-apply': ['Reflect.apply'],
  'no-reflect-get': ['Reflect.get'],
  'no-schema-optional': ['Schema.optional'],
  'no-unbounded-byte-buffer': ['Stream.mkUint8Array', 'Stream.mkString'],
  'router-subscription-in-root': ['Router.subscription'],
};

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'banned',
};

/**
 * The rule registered under a name.
 */
const bannedRule = (name: string) => {
  return Option.getOrThrow(Record.get(bannedMemberRules, name)).rule;
};

Array.forEach(Record.toEntries(MEMBERS), ([name, members]) => {
  ruleTester.run(`house/${name}`, bannedRule(name), {
    invalid: Array.map(members, (member) => {
      return {
        code: `const used = ${member}(input);`,
        errors: [ERROR],
      };
    }),
    valid: Array.map(members, (member) => {
      return `import { ${Array.headNonEmpty(String.split(member, '.'))} } from './local'; const used = ${member}(input);`;
    }),
  });
});

ruleTester.run('house/no-detached-effect-run', bannedRule('no-detached-effect-run'), {
  invalid: [
    {
      code: "import { runPromise } from 'effect/Effect'; const bytes = runPromise(asset.readBytes);",
      errors: [ERROR],
      name: 'a member imported by name, reported at the import',
    },
    {
      code: "import { Effect as Fx } from 'effect'; Fx.runFork(program);",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import * as Fx from 'effect/Effect'; const bytes = Fx.runPromise(asset.readBytes);",
      errors: [ERROR],
      name: 'a namespace import of the module',
    },
  ],
  valid: [
    "import { HttpEffect } from 'effect/http'; HttpEffect.scopeDisableClose(request);",
    'const run = Effect.runPromiseWith(services);',
    'const response = runtime.runPromise(program, { signal });',
    "import { runPromise } from 'other-library'; runPromise(task);",
    "import type { Effect } from 'effect'; const program: Effect.Effect<void> = task;",
  ],
});

ruleTester.run('house/no-define-plugin', bannedRule('no-define-plugin'), {
  invalid: [
    {
      code: "import { definePlugin } from 'vite-plus/lint/plugins'; export default definePlugin({ meta: { name: 'atlas' }, rules: {} });",
      errors: [ERROR],
      name: 'the import',
    },
    {
      code: "import { definePlugin as define } from 'vite-plus/lint/plugins'; export default define({ meta: { name: 'atlas' }, rules: {} });",
      errors: [ERROR],
      name: 'a renamed import, reported at the import',
    },
  ],
  valid: [
    {
      code: "import { definePlugin } from './local'; export default definePlugin({ meta: { name: 'atlas' }, rules: {} });",
      name: 'a local function of the same name',
    },
    {
      code: "import { defineRule } from 'vite-plus/lint/plugins'; export const rule = defineRule({ create: () => ({}) });",
      name: 'defineRule, which a rule is still written with',
    },
  ],
});

describe('house/no-catch-cause message', () => {
  it('names Effect.exit as the route for a failure that is logged and dropped', () => {
    assert.include(messageOf(bannedRule('no-catch-cause'), 'banned'), 'Effect.exit');
  });
});
