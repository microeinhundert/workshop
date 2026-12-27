import { assert, describe, it } from '@effect/vitest';

import { missingEffectImports } from '#src/shared/lib/effect/case-imports.ts';

describe('the imports the rule tester adds to a case', () => {
  it.each([
    {
      code: 'Effect.map(load, count);',
      imports: "\n\nimport { Effect } from 'effect';",
      when: 'a module the case reads',
    },
    {
      code: 'pipe(clock, Layer.succeed(Clock));',
      imports: "\n\nimport { Clock, Layer, pipe } from 'effect';",
      when: 'a module named on its own, and pipe',
    },
    {
      code: "import { Effect } from 'effect'; const found: Option.Option<string> = Effect.runSync(load);",
      imports: "\n\nimport { Option } from 'effect';",
      when: 'a module only a type names, beside an import of another',
    },
    {
      code: 'Array.filterMap(entries, keep); const kept: Record.ReadonlyRecord<string, number> = {};',
      imports: "\n\nimport { Array, Record } from 'effect';",
      when: 'a module with a name the language has too, by a member it lacks there',
    },
    {
      code: "Effect.scoped(ChildProcess.make('git', args));",
      imports: "\n\nimport { Effect } from 'effect';\nimport { ChildProcess } from 'effect/process';",
      when: 'a module of a subpath, by a member it has',
    },
  ])('are those of $when', ({ code, imports }) => {
    const missing = missingEffectImports(code);

    assert.strictEqual(missing, imports);
  });

  it.each([
    {
      code: 'Array.from(entries); String(entry); Number.isInteger(count);',
      when: 'a global with the name of a module',
    },
    {
      code: 'const counts: Record<string, number> = {}; const all: Iterable<string> = names;',
      when: 'a type of the language with the name of a module',
    },
    {
      code: "import * as Fx from 'effect/Effect'; import { Option } from './local.ts'; Option.map(load, Fx.never);",
      when: 'the end of a path, and a name the case imports from elsewhere',
    },
    {
      code: "import { type Effect, Option as Maybe } from 'effect'; Maybe.map(load, count);",
      when: 'a name the case imports as a type or under another one',
    },
    {
      code: 'const { Effect } = modules; class Layer {} type Option = string; Effect.map(load, count);',
      when: 'a name the case declares',
    },
    {
      code: 'Command.define(name); Failed.make({ reason });',
      when: 'a name no module of Effect with that member has',
    },
  ])('are none for $when', ({ code }) => {
    const missing = missingEffectImports(code);

    assert.strictEqual(missing, '');
  });
});
