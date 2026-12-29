import { CONTENT_FOLDER, contentPages } from '@microeinhundert/docs/testing';
import { Effect, FileSystem, Function, Path, pipe, String } from 'effect';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { REFERENCE_FOLDER } from '#src/shared/model/reference/reference-pages.ts';

/**
 * The folder of the Guides tab, below this package: every hand-written
 * page, which the quoted page paths of the checks are relative to.
 */
export const GUIDES_FOLDER = `${CONTENT_FOLDER}/(guides)`;

/**
 * The MDX pages of the Guides tab: the ones written by hand, and the Glossary page of harness-kit's glossary.
 */
export const handWrittenPages = contentPages((file) => {
  return !pipe(file, String.startsWith(`${REFERENCE_FOLDER}/`));
});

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
