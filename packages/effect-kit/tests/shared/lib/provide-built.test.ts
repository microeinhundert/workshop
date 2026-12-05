import { assert, describe, expectTypeOf, it } from '@effect/vitest';
import { Context, Effect, Layer, Ref, type Scope } from 'effect';

import { provideBuilt } from '#src/shared/lib/provide-built.ts';

/**
 * What the services under test say.
 */
interface Words {
  readonly text: string;
}

/**
 * A service the effects under test read.
 */
class Greeting extends Context.Service<Greeting, Words>()('@microeinhundert/effect-kit/tests/shared/lib/provide-built.test/Greeting') {}

/**
 * Another service, which the layer under test does not provide.
 */
class Farewell extends Context.Service<Farewell, Words>()('@microeinhundert/effect-kit/tests/shared/lib/provide-built.test/Farewell') {}

/**
 * The effect that reads the greeting.
 */
const greet = Effect.map(Effect.service(Greeting), ({ text }) => {
  return text;
});

/**
 * A layer that provides the greeting.
 */
const greetingLayer = Layer.succeed(
  Greeting,
  Greeting.of({
    text: 'hello',
  }),
);

describe('provideBuilt', () => {
  it.effect('provides what the layer builds to the effect', () => {
    return Effect.gen(function* () {
      const text = yield* greet.pipe(provideBuilt(greetingLayer));

      assert.strictEqual(text, 'hello');
    });
  });

  it.effect('releases the layer when the effect ends', () => {
    return Effect.gen(function* () {
      const released = yield* Ref.make(false);

      const resource = Layer.effect(
        Greeting,
        Effect.acquireRelease(
          Effect.succeed(
            Greeting.of({
              text: 'hello',
            }),
          ),
          () => {
            return Ref.set(released, true);
          },
        ),
      );

      yield* greet.pipe(provideBuilt(resource));

      const isReleased = yield* Ref.get(released);

      assert.isTrue(isReleased);
    });
  });

  it.effect('leaves the services the layer does not provide to the caller', () => {
    return Effect.gen(function* () {
      const both = Effect.zip(greet, Effect.service(Farewell));
      const provided = both.pipe(provideBuilt(greetingLayer));

      expectTypeOf(provided).toExtend<Effect.Effect<readonly [string, Farewell['Service']], never, Farewell>>();

      const [text, farewell] = yield* provided.pipe(
        Effect.provideService(
          Farewell,
          Farewell.of({
            text: 'bye',
          }),
        ),
      );

      assert.deepStrictEqual([text, farewell.text], ['hello', 'bye']);
    });
  });

  it.effect('leaves a Scope the effect needs to the caller, which releases it', () => {
    return Effect.gen(function* () {
      const released = yield* Ref.make(false);

      const held = Effect.acquireRelease(Effect.succeed('held'), () => {
        return Ref.set(released, true);
      });

      const provided = held.pipe(provideBuilt(greetingLayer));

      expectTypeOf<Effect.Services<typeof provided>>().toEqualTypeOf<Scope.Scope>();

      const releasedInside = yield* Effect.scoped(
        Effect.gen(function* () {
          yield* provided;

          return yield* Ref.get(released);
        }),
      );

      const releasedOutside = yield* Ref.get(released);

      assert.deepStrictEqual([releasedInside, releasedOutside], [false, true]);
    });
  });

  it.effect('fails with the failure of the layer', () => {
    return Effect.gen(function* () {
      const failing = Layer.effect(Greeting, Effect.fail('no greeting'));
      const message = yield* greet.pipe(provideBuilt(failing), Effect.flip);

      assert.strictEqual(message, 'no greeting');
    });
  });
});
