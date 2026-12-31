import { Effect, FileSystem, Option, Path, Predicate } from 'effect';
import { Url } from 'effect/http';
import { create, type Font } from 'fontkit';

import { typesetterFor } from '#src/features/map/lib/typesetter.ts';
import { lookIn, type Scheme } from '#src/features/map/model/look.ts';

/**
 * The file of the typeface with the letters of the Latin script.
 */
const TYPEFACE = import.meta.resolve('@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2');

/**
 * The stylesheet with the colours and sizes of the component.
 */
const TOKENS = `${import.meta.dirname}/../../../shared/ui/tokens.css`;

/**
 * Reads the typeface.
 */
const readFont = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(TYPEFACE));
  const file = yield* path.fromFileUrl(url);
  const content = yield* fileSystem.readFile(file);

  return yield* Effect.fromOption(
    Option.liftPredicate(create(content), (read): read is Font => {
      return Predicate.hasProperty(read, 'layout');
    }),
  );
});

/**
 * Reads what an image is drawn with: the typeface and the look of the component. Both come
 * with this package, so one that cannot be read is a defect.
 */
export const readTools = Effect.fn('readTools')(function* (scheme: Scheme) {
  const fileSystem = yield* FileSystem.FileSystem;
  const font = yield* readFont;
  const stylesheet = yield* fileSystem.readFileString(TOKENS);

  return {
    look: lookIn(stylesheet, scheme),
    typesetter: typesetterFor(font),
  };
}, Effect.orDie);
