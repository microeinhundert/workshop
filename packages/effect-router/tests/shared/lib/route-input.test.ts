import { assert, describe, layer } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { formOf, paramsOf, searchOf } from '#src/shared/lib/route-input.ts';
import { greetingLayer, routes, served } from '#tests/helpers/served-routes.ts';

/**
 * A field the tests send as text and read as a number.
 */
const Numbered = Schema.Struct({
  act: Schema.FiniteFromString,
});

/**
 * Reads the act of a request's form.
 */
const readForm = formOf(Numbered);

/**
 * Reads the act of a request's params.
 */
const readParams = paramsOf(Numbered);

/**
 * Reads the act of a request's search.
 */
const readSearch = searchOf(Numbered);

/**
 * A form with one act.
 */
const formWith = (act: string) => {
  const form = new FormData();

  form.set('act', act);

  return form;
};

describe('Route input', () => {
  layer(greetingLayer)((it) => {
    /**
     * Routes that answer with the act each reads of its request.
     */
    const acts = served({
      form: {
        action: routes.handler(readForm),
      },
      'params/:act': {
        loader: routes.handler(readParams),
      },
      search: {
        loader: routes.handler(readSearch),
      },
    });

    it.effect.each([
      {
        init: {},
        path: 'params/3',
      },
      {
        init: {},
        path: 'search?act=3',
      },
      {
        init: {
          body: formWith('3'),
          method: 'POST',
        },
        path: 'form',
      },
    ])('decodes the input of $path', ({ init, path }) => {
      return Effect.gen(function* () {
        const ask = yield* acts;
        const answer = yield* ask(path, init);

        const text = yield* Effect.promise(() => {
          return answer.text();
        });

        assert.strictEqual(text, '{"act":3}');
      });
    });

    it.effect.each([
      {
        init: {},
        path: 'params/three',
      },
      {
        init: {},
        path: 'search?act=three',
      },
      {
        init: {
          body: formWith('three'),
          method: 'POST',
        },
        path: 'form',
      },
      {
        init: {
          body: 'act=3',
          method: 'POST',
        },
        path: 'form',
      },
    ])('answers 400 to an input of $path its schema refuses', ({ init, path }) => {
      return Effect.gen(function* () {
        const ask = yield* acts;
        const answer = yield* ask(path, init);

        assert.strictEqual(answer.status, 400);
      });
    });
  });
});
