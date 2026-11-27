import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';

import { EffectUiPages } from '#src/app/http/effect-ui-pages.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A Studio whose library page renders with Effect UI.
 */
const effectUiStudio = studio({
  replacements: Layer.succeed(EffectUiPages, ['library']),
});

/**
 * The page the given Studio answers the given path with.
 */
const pageAt = Effect.fnUntraced(function* (fixture: Studio, path: string) {
  return yield* Effect.flatMap(fixture.get(path), responseText);
});

describe('Effect UI library page', () => {
  it.effect('renders the library with Remix while its switch is off, until the viewer it opens is ported', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const page = yield* pageAt(fixture, '/library');

      assert.notInclude(page, 'id="state"');
    });
  });

  it.effect('server-renders the empty library and the empty favorites with the state the client adopts', () => {
    return Effect.gen(function* () {
      const fixture = yield* effectUiStudio;

      const library = yield* pageAt(fixture, '/');
      const favorites = yield* pageAt(fixture, '/library?filter=favorites');

      assert.match(library, /<title[^>]*>Library · FLUX Person Compose Studio<\/title>/u);
      assert.include(library, 'id="state"');
      assert.include(library, 'Your library starts here');
      assert.match(favorites, /<title[^>]*>Favorites · FLUX Person Compose Studio<\/title>/u);
      assert.include(favorites, 'No favorites yet');
      assert.include(favorites, 'Show all images');
    });
  });

  it.effect('server-renders the stored images with their count', () => {
    return Effect.gen(function* () {
      const fixture = yield* effectUiStudio;
      yield* fixture.completed;

      const page = yield* pageAt(fixture, '/library');

      assert.match(page, /<main id="main"[^>]*>.*1 image/su);
      assert.include(page, 'data-state="ready"');
    });
  });
});
