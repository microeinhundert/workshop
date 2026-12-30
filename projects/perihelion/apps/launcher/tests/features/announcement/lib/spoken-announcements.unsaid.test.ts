import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Fiber, Layer, Option, String } from 'effect';

import { announced, announcing, artist, heard, heardStates, launcherFolder } from '#tests/helpers/announcement-runs.ts';

/**
 * The generic welcome.
 */
const GENERIC = 'Welcome to Perihelion.';

/**
 * Has an artist announced and gives what the Stage gets for both parts, and how the voice was told to be.
 */
const announcedAndHeard = Effect.fnUntraced(function* (name: string) {
  const states = yield* heardStates(3);
  const id = yield* announced(artist(name));
  const welcome = yield* heard(id, 'welcome');
  const greeting = yield* heard(id, 'greeting');

  return {
    greeting,
    states: yield* Fiber.join(states),
    welcome,
  };
});

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('a name that is not said', (it) => {
  it.effect.each([
    {
      name: '初音ミク',
      state: 'unsayable',
    },
    {
      name: '!!!',
      state: 'unsayable',
    },
    {
      name: String.repeat('a', 65),
      state: 'tooLong',
    },
  ])('is told of $name as $state, and the generic words are served', ({ name, state }) => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { spoken, value } = yield* announcing(folder, announcedAndHeard(name));

      assert.deepStrictEqual(spoken, [GENERIC]);
      assert.strictEqual(value.welcome.text, GENERIC);
      assert.deepStrictEqual(value.states, ['ready', 'preparing', state]);
    });
  });

  it.effect('is not told where the person wrote how it is said', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const states = yield* heardStates(3);

          const id = yield* announced(
            Option.some({
              name: '初音ミク',
              sayAs: Option.some('Hatsune Miku'),
            }),
          );

          yield* heard(id, 'welcome');

          return yield* Fiber.join(states);
        }),
      );

      assert.deepStrictEqual(value, ['ready', 'preparing', 'ready']);
    });
  });
});
