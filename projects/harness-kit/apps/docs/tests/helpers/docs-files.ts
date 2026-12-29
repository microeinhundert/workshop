import { CONTENT_FOLDER, contentPages } from '@microeinhundert/docs/testing';
import { Array, Effect, FileSystem, Function, Path, pipe, Predicate, String } from 'effect';

import { GENERATED_FOLDERS } from '#src/shared/lib/generated-pages.ts';
import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';

/**
 * The folder of the Guides tab, below this package: every hand-written
 * page, which the quoted page paths of the checks are relative to.
 */
export const GUIDES_FOLDER = `${CONTENT_FOLDER}/(guides)`;

/**
 * Whether a path below the content folder is a file only the build writes, or lies in a folder only the build writes.
 */
const isGenerated = (file: string) => {
  return Array.some(GENERATED_FOLDERS, (generated) => {
    return file === generated || pipe(file, String.startsWith(`${generated}/`));
  });
};

/**
 * The MDX pages of the content folder written by hand: every one but those of the folders the build generates.
 */
export const handWrittenPages = contentPages(Predicate.not(isGenerated));

/**
 * Every MDX page of the content folder, the ones the build generates (the reference) included.
 */
export const everyContentPage = contentPages(Function.constTrue);

/**
 * Every page of the docs written by hand: the site's own and the README of
 * harness-kit, read from the installed package and held to the same names.
 */
export const docsPages = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const site = yield* handWrittenPages;
  const dist = yield* harnessKitDist;
  const readme = yield* fileSystem.readFileString(path.join(dist, '..', 'README.md'));

  return [
    ...site,
    {
      file: 'projects/harness-kit/packages/harness-kit/README.md',
      text: readme,
    },
  ];
});
