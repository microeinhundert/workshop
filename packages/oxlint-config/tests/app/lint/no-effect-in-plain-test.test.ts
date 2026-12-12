import { assert, describe, it } from '@effect/vitest';

import { noEffectInPlainTest } from '#src/app/lint/no-effect-in-plain-test.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The imports of a test file that registers tests with `@effect/vitest`.
 */
const IMPORTS = "import { it, layer } from '@effect/vitest'; import { Effect } from 'effect';";

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'effectInPlainTest',
};

/**
 * A rejected test file, reported once.
 */
const rejected = (code: string) => {
  return {
    code: `${IMPORTS} ${code}`,
    errors: [ERROR],
  };
};

ruleTester.run('house/no-effect-in-plain-test', noEffectInPlainTest, {
  invalid: [
    rejected('it("runs", () => Effect.gen(function* () { yield* run; }));'),
    rejected('it("runs", () => { return Effect.gen(function* () { yield* run; }); });'),
    rejected('it("runs", function () { return Effect.succeed(1); });'),
    rejected('it("runs", () => Effect.succeed(1).pipe(Effect.map(double)));'),
    rejected('it("runs", () => Effect.succeed(1).pipe(Effect.map(double), Effect.asVoid));'),
    rejected('it("runs", async () => Effect.gen(function* () { yield* run; }));'),
    rejected('it.only("runs", () => Effect.gen(function* () { yield* run; }));'),
    rejected('it.skip("runs", () => Effect.gen(function* () { yield* run; }));'),
    rejected('it.each([1, 2])("runs", (n) => Effect.succeed(n));'),
    rejected('it.for([1, 2])("runs", (n) => Effect.succeed(n));'),
    rejected('it.concurrent.skip("runs", () => Effect.succeed(1));'),
    rejected('it.skip.each([1, 2])("runs", (n) => Effect.succeed(n));'),
    rejected('it("runs", () => Effect.gen(function* () { yield* run; }), 5000);'),
    rejected('layer(Services)("suite", (it) => { it("runs", () => Effect.gen(function* () { yield* run; })); });'),
    rejected('layer(Services)("suite", (nodeIt) => { nodeIt("runs", () => Effect.succeed(1)); });'),
    {
      code: "import { test } from 'vitest'; import { Effect } from 'effect'; test('runs', () => Effect.succeed(1));",
      errors: [ERROR],
    },
    {
      code: "import { it as spec } from '@effect/vitest'; import { Effect as Fx } from 'effect'; spec('runs', () => Fx.gen(function* () { yield* run; }));",
      errors: [ERROR],
    },
    {
      code: "it('runs', () => Effect.gen(function* () { yield* run; }));",
      errors: [ERROR],
    },
    {
      code: `${IMPORTS} it("runs", () => { if (flag) { return Effect.succeed(1); } return Effect.succeed(2); });`,
      errors: [ERROR, ERROR],
    },
    {
      code: `${IMPORTS} it("runs", () => Effect.succeed(1));`,
      errors: [
        {
          message:
            'This test never runs its body: Vitest awaits only a promise, and an Effect has no `then`, so the test passes without running. Register it with `it.effect("name", () => Effect.gen(…))` (`it.live` for the live clock), or run the Effect and return the promise.',
        },
      ],
    },
  ],
  valid: [
    `${IMPORTS} it.effect("runs", () => Effect.gen(function* () { yield* run; }));`,
    `${IMPORTS} it.live("runs", () => Effect.succeed(1));`,
    `${IMPORTS} it.effect.skip("runs", () => Effect.succeed(1));`,
    `${IMPORTS} it.effect.prop("runs", [arbitrary], () => Effect.succeed(1));`,
    `${IMPORTS} it.effect.each([1, 2])("runs", (n) => Effect.succeed(n));`,
    `${IMPORTS} it.layer(Services)("runs", () => Effect.succeed(1));`,
    `${IMPORTS} layer(Services)("suite", (it) => { it.effect("runs", () => Effect.succeed(1)); });`,
    `${IMPORTS} it("runs", () => Effect.runPromise(run));`,
    `${IMPORTS} it("runs", async () => { const value = Effect.runSync(run); assert.equal(value, 1); });`,
    `${IMPORTS} it("runs", () => { const program = Effect.succeed(1); assert.isDefined(program); });`,
    `${IMPORTS} it("runs", () => { return Effect.runPromise(Effect.succeed(1)); });`,
    `${IMPORTS} it("runs", () => { const make = () => Effect.succeed(1); assert.isDefined(make); });`,
    `${IMPORTS} it("runs", () => { assert.isDefined(Effect.succeed(1)); });`,
    `${IMPORTS} it("runs", () => { assert.equal(run, 1); });`,
    `${IMPORTS} it("runs", () => run.pipe(Effect.runPromise));`,
    `${IMPORTS} it("runs", () => Effect.succeed(1).pipe(Effect.map(double), Effect.runPromise));`,
    `${IMPORTS} it("runs", () => Promise.resolve(1));`,
    "import { it } from 'other'; it('runs', () => Effect.succeed(1));",
    "import { Effect } from 'other'; it('runs', () => Effect.succeed(1));",
    'import { Effect } from \'effect\'; const it = makeIt(); it("runs", () => Effect.succeed(1));',
    `${IMPORTS} describe("suite", () => Effect.succeed(1));`,
    `${IMPORTS} register("runs", () => Effect.succeed(1));`,
  ],
});

describe('house/no-effect-in-plain-test', () => {
  it('names the cause and the fix in its message', () => {
    assert.include(messageOf(noEffectInPlainTest, 'effectInPlainTest'), 'it.effect');
  });
});
