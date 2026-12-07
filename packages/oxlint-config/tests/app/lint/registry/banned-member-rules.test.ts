import { Array, Record, String } from 'effect';

import { bannedMemberRules } from '#src/app/lint/registry/banned-member-rules.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The members each banned-member rule bans, as the rows of its table name them.
 */
const MEMBERS = {
  'no-catch-cause': ['Effect.catchCause', 'Effect.ignoreCause', 'Channel.catchCauseIf', 'Layer.catchCause', 'Sink.catchCause', 'Stream.catchCauseFilter'],
  'no-detached-effect-run': ['Effect.runPromise', 'Effect.runSync', 'Effect.runFork', 'Stream.toAsyncIterable', 'Stream.toReadableStream'],
  'no-effect-from-result': ['Effect.fromResult'],
  'no-manual-scope-transfer': ['HttpEffect.scopeDisableClose', 'HttpEffect.scopeTransferToStream'],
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

Array.forEach(Record.toEntries(MEMBERS), ([name, members]) => {
  ruleTester.run(`house/${name}`, bannedMemberRules[name], {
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

ruleTester.run('house/no-detached-effect-run', bannedMemberRules['no-detached-effect-run'], {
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
