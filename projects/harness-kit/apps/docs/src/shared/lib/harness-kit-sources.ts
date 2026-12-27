import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path } from 'effect';
import { Url } from 'effect/http';

import { decodeHarnessKitReference } from '#src/shared/model/harness-kit-reference.ts';
import { HarnessKitReferenceMissing } from '#src/shared/model/reference-failures.ts';

/**
 * The folder of harness-kit's bundled entries, beside which its build writes `reference.json`: the folder of the
 * module `@microeinhundert/harness-kit` resolves to.
 */
export const harnessKitDist = Effect.gen(function* () {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('@microeinhundert/harness-kit')));
  const entry = yield* path.fromFileUrl(url);

  return path.dirname(entry);
});

/**
 * The reference harness-kit's build wrote into the given folder of its bundle, read and decoded; a folder without one
 * fails with what builds it.
 */
export const readHarnessKitReference = Effect.fn('readHarnessKitReference')(function* (dist: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(dist, 'reference.json');

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.catchReason('PlatformError', 'NotFound', (cause) => {
      return Effect.fail(
        HarnessKitReferenceMissing.make({
          cause,
          message: `${file} is missing: harness-kit's build writes it, so build the kit first (npm run build --prefix projects/harness-kit/packages/harness-kit; the root prepare script builds it on npm ci).`,
        }),
      );
    }),
  );

  return yield* decodeHarnessKitReference(text);
});

/**
 * The reference harness-kit's build wrote beside its bundle, read and decoded.
 */
export const harnessKitReference = Effect.gen(function* () {
  const dist = yield* harnessKitDist;

  return yield* readHarnessKitReference(dist);
});

/**
 * harness-kit's glossary, relative to the repository's root, whose "Language" section the Glossary page shows.
 */
const GLOSSARY_SOURCE = 'projects/harness-kit/GLOSSARY.md';

/**
 * harness-kit's glossary, whose terms the Glossary page shows.
 */
export const repositoryGlossary = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return yield* fileSystem.readFileString(path.join(root, GLOSSARY_SOURCE));
});
