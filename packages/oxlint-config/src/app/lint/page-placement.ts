import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { moduleDirectories } from '../../shared/lib/module-place.ts';
import { staticString } from '../../shared/lib/static-name.ts';

/**
 * The directory below `src/` that holds the pages, in folders that mirror their URLs.
 */
const PAGES = 'pages';

/**
 * The directory below `src/` that holds the app shell, the one source directory besides a page's own that imports a
 * page.
 */
const APP = 'app';

/**
 * The directory that holds a package's source; the directories below it give a module its place.
 */
const SOURCE = 'src';

/**
 * The directory that holds a package's tests.
 */
const TESTS = 'tests';

/**
 * The prefix of a subpath import into a package's source.
 */
const SOURCE_IMPORT = '#src/';

/**
 * The segment of a relative specifier that names the directory above.
 */
const PARENT = '..';

/**
 * The segment of a relative specifier that names the directory it starts from.
 */
const CURRENT = '.';

/**
 * Where a module sits for this rule: whether it is a test, and the directories below `src/` that hold it.
 */
interface PagePlace {
  readonly isTest: boolean;
  readonly sourceDirectories: readonly string[];
}

/**
 * The equivalence of two directory paths, segment by segment.
 */
const sameDirectories = Array.makeEquivalence(String.Equivalence);

/**
 * Whether the directories below `src/` lie under `src/pages/`.
 */
const isInPages = (sourceDirectories: readonly string[]): boolean => {
  return pipe(Array.head(sourceDirectories), Option.contains(PAGES));
};

/**
 * The directories below the last `src/` of a module's directories, when it sits in a package's source.
 */
const belowSource = (directories: readonly string[]): Option.Option<readonly string[]> => {
  return pipe(
    Array.findLastIndex(directories, (directory) => {
      return directory === SOURCE;
    }),
    Option.map((index) => {
      return Array.drop(directories, index + 1);
    }),
  );
};

/**
 * The place of a module, from its path.
 */
const pagePlace = (filename: string): PagePlace => {
  const directories = moduleDirectories(filename);

  return {
    isTest: Array.contains(directories, TESTS),
    sourceDirectories: pipe(belowSource(directories), Option.getOrElse(Function.constant([]))),
  };
};

/**
 * The climbs still to make after a specifier segment read from the right, and the directory it keeps: `..` adds a
 * climb, `.` keeps nothing, and any other segment is cancelled by a pending climb or kept.
 */
const readSegment = (climbs: number, segment: string): readonly [number, readonly string[]] => {
  return Match.value(segment).pipe(
    Match.withReturnType<readonly [number, readonly string[]]>(),
    Match.when(PARENT, () => {
      return [climbs + 1, []];
    }),
    Match.when(CURRENT, () => {
      return [climbs, []];
    }),
    Match.orElse(() => {
      if (climbs > 0) {
        return [climbs - 1, []];
      }

      return [climbs, [segment]];
    }),
  );
};

/**
 * The directories a relative specifier leads to from the given directories: `..` climbs one, `.` stays and every
 * other segment descends.
 */
const resolvedDirectories = (from: readonly string[], segments: readonly string[]): readonly string[] => {
  const [climbs, kept] = Array.mapAccum(Array.reverse(segments), 0, readSegment);

  return [...Array.dropRight(from, climbs), ...Array.reverse(Array.flatten(kept))];
};

/**
 * The directories below `src/` of the module an import specifier names, when it names one of the package's source:
 * through the `#src/` subpath import or relative to the importing module.
 */
const importedDirectories = (place: PagePlace, specifier: string): Option.Option<readonly string[]> => {
  const segments = Array.dropRight(String.split(specifier, '/'), 1);

  if (pipe(specifier, String.startsWith(SOURCE_IMPORT))) {
    return Option.some(Array.drop(segments, 1));
  }

  if (pipe(specifier, String.startsWith(CURRENT))) {
    return Option.some(resolvedDirectories(place.sourceDirectories, segments));
  }

  return Option.none();
};

/**
 * Whether a module may import whatever it likes from `src/pages/`: a test, or a module of the app shell.
 */
const mayImportAnyPage = (place: PagePlace): boolean => {
  return place.isTest || pipe(Array.head(place.sourceDirectories), Option.contains(APP));
};

/**
 * The message an import of a page module earns, when it earns one: none from the app shell, a test or the page's own
 * directory, `otherPageImport` from another page and `pageImport` from anywhere else.
 */
const pageImportMessage = (place: PagePlace, imported: readonly string[]): Option.Option<'otherPageImport' | 'pageImport'> => {
  if (!isInPages(imported) || mayImportAnyPage(place)) {
    return Option.none();
  }

  if (!isInPages(place.sourceDirectories)) {
    return Option.some('pageImport');
  }

  if (sameDirectories(place.sourceDirectories, imported)) {
    return Option.none();
  }

  return Option.some('otherPageImport');
};

/**
 * Reports an import of a page module that the importing module may not make, by the source of a static or dynamic
 * `import` or of an `export … from`. A dynamic import of a computed specifier names no module the rule can place.
 */
const checkImport = (context: Context, place: PagePlace, node: ESTree.Node) => {
  const message = pipe(
    staticString(node),
    Option.flatMap((source) => {
      return pipe(
        importedDirectories(place, source),
        Option.flatMap((imported) => {
          return pageImportMessage(place, imported);
        }),
        Option.map((messageId) => {
          return {
            messageId,
            source,
          };
        }),
      );
    }),
  );

  if (Option.isNone(message)) {
    return;
  }

  context.report({
    data: {
      source: message.value.source,
    },
    messageId: message.value.messageId,
    node,
  });
};

/**
 * Reports the source of an `export … from` that imports a page module the module may not import.
 */
const checkExportSource = (context: Context, place: PagePlace, node: ESTree.ExportAllDeclaration | ESTree.ExportNamedDeclaration) => {
  if (Predicate.isNull(node.source)) {
    return;
  }

  checkImport(context, place, node.source);
};

/**
 * The visitors of every way a module names another: an import, a dynamic import and an `export … from`.
 */
const importVisitors = (context: Context, place: PagePlace) => {
  return {
    ExportAllDeclaration: (node: ESTree.ExportAllDeclaration) => {
      checkExportSource(context, place, node);
    },
    ExportNamedDeclaration: (node: ESTree.ExportNamedDeclaration) => {
      checkExportSource(context, place, node);
    },
    ImportDeclaration: (node: ESTree.ImportDeclaration) => {
      checkImport(context, place, node.source);
    },
    ImportExpression: (node: ESTree.ImportExpression) => {
      checkImport(context, place, node.source);
    },
  };
};

/**
 * Keeps the pages in `src/pages/` apart from the rest of the source: only the app shell (`src/app/`) and the tests
 * import a page, and a page's modules import from their own page directory but never from another page.
 */
export const pagePlacement = defineRule({
  create: (context) => {
    return importVisitors(context, pagePlace(context.filename));
  },
  meta: {
    docs: {
      description: 'Let only the app shell, the tests and the page itself import a module of `src/pages/`.',
    },
    messages: {
      otherPageImport: '`{{source}}` belongs to another page; a page imports only from its own directory. Move what both pages need into a feature or `shared/`.',
      pageImport: '`{{source}}` is a page; only the app shell (`src/app/`) and the tests import a page. Move what this module needs from it into a feature or `shared/`.',
    },
    type: 'suggestion',
  },
});
