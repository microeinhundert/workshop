import { NodeServices } from '@effect/platform-node';
import { Array, type Context, Duration, Effect, FileSystem, Layer, Path, pipe, type Predicate, String } from 'effect';

/**
 * A page of the docs as it is written: where it lies, for a failure to name, and its text.
 */
export interface WrittenPage {
  readonly file: string;
  readonly text: string;
}

/**
 * The folder of a contribution's content, below its package.
 */
export const CONTENT_FOLDER = 'content/docs';

/**
 * The MDX pages of the content folder whose path below it the given predicate
 * keeps, read from the folder of the contribution's package the suite runs in.
 */
export const contentPages = Effect.fn('contentPages')(function* (keep: Predicate.Predicate<string>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(CONTENT_FOLDER, {
    recursive: true,
  });

  const pages = Array.filter(files, (file) => {
    return pipe(file, String.endsWith('.mdx')) && keep(file);
  });

  return yield* Effect.forEach(
    pages,
    Effect.fnUntraced(function* (file: string) {
      const text = yield* fileSystem.readFileString(path.join(CONTENT_FOLDER, file));

      const page: WrittenPage = {
        file: path.join(CONTENT_FOLDER, file),
        text,
      };

      return page;
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * The MDX pages of the content folder written by hand: every one but those below the folder the build writes.
 */
export const handWrittenPages = (generatedFolder: string) => {
  return contentPages((file) => {
    return !pipe(file, String.startsWith(`${generatedFolder}/`));
  });
};

/**
 * The text of the hand-written guide at the given path below the content folder.
 */
export const guideText = Effect.fn('guideText')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(CONTENT_FOLDER, file));
});

/**
 * The README of a package that its users read: the package's folder from the root, and the README's path in it.
 */
interface UserReadme {
  readonly packageFolder: string;
  readonly readme: string;
}

/**
 * Every page of a contribution's docs written by hand: the site's own and the
 * README users read (`readme`, a path in the package), from the installed package's
 * folder. A failure names it by its path from the root, below `packageFolder`.
 */
export const pagesWithReadme = Effect.fn('pagesWithReadme')(function* (generatedFolder: string, installedFolder: string, { packageFolder, readme: file }: UserReadme) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const site = yield* handWrittenPages(generatedFolder);
  const text = yield* fileSystem.readFileString(path.join(installedFolder, file));

  const readme: WrittenPage = {
    file: path.join(packageFolder, file),
    text,
  };

  return [...site, readme];
});

/**
 * How long a suite may take to print a contribution's reference:
 * starting Node on the tool's sources takes a second, far below it.
 */
export const PRINT_TIMEOUT = Duration.seconds(30);

/**
 * The layer of a contribution's printed-reference service: runs the printer
 * once, when the suite starts, and gives every case of the suite its reference.
 */
export const printedReferenceLayer = <Identifier, Reference, Failure, Requirements>(service: Context.Key<Identifier, Reference>, reference: Effect.Effect<Reference, Failure, Requirements>) => {
  return Layer.effect(service, reference).pipe(Layer.provideMerge(NodeServices.layer));
};
