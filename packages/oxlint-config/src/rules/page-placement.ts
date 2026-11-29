import { Array, Function, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { componentBindings, componentNameLiteral, moduleDirectories, modulePlace } from '../shared/component-files.ts';
import { componentDefinitions } from '../shared/effect-ui-components.ts';

/**
 * The directory that holds a feature's pages.
 */
const PAGES = 'pages';

/**
 * The directory that holds a package's source; the directories below it give a module its place.
 */
const SOURCE = 'src';

/**
 * The directory that holds a package's tests.
 */
const TESTS = 'tests';

/**
 * The directory that holds a feature's or the app's view components.
 */
const UI = 'ui';

/**
 * The directories below `src/` whose modules may import a page: the app, whose shell and route table place the pages,
 * and the pages themselves.
 */
const PAGE_IMPORTERS: readonly string[] = ['app', PAGES];

/**
 * An import specifier that names a module in a `pages/` directory.
 */
const PAGE_SPECIFIER = /(?:^|\/)pages\//u;

/**
 * The suffix of a page's name.
 */
const PAGE_SUFFIX = 'Page';

/**
 * Where a module sits for this rule: whether it is the root module of a page or a test, and the directories below
 * `src/` that hold it.
 */
interface PagePlace {
  readonly isPageRoot: boolean;
  readonly isTest: boolean;
  readonly sourceDirectories: readonly string[];
}

/**
 * The place of a module, from its path.
 */
const pagePlace = (filename: string): PagePlace => {
  const directories = moduleDirectories(filename);
  const place = modulePlace(filename);

  const sourceDirectories = pipe(
    Array.findLastIndex(directories, (directory) => {
      return directory === SOURCE;
    }),
    Option.match({
      onNone: Function.constant([]),
      onSome: (index) => {
        return Array.drop(directories, index + 1);
      },
    }),
  );

  return {
    isPageRoot: Array.contains(sourceDirectories, PAGES) && place.stem === place.directory,
    isTest: Array.contains(directories, TESTS),
    sourceDirectories,
  };
};

/**
 * Whether a component's name ends in `Page`, as a page's does.
 */
const isPageName = (name: string): boolean => {
  return pipe(name, String.endsWith(PAGE_SUFFIX));
};

/**
 * The `name` literals the `Html.component` definitions of a module give.
 */
const definitionNames = (program: ESTree.Program): readonly ESTree.StringLiteral[] => {
  return Array.flatMap(componentDefinitions(program), (declarator) => {
    return pipe(Option.fromNullishOr(declarator.init), Option.flatMap(componentNameLiteral), Option.toArray);
  });
};

/**
 * Reports a name of a `ui/` component that ends in `Page`.
 */
const checkUiName = (context: Context, name: string, node: ESTree.Node) => {
  if (!isPageName(name)) {
    return;
  }

  context.report({
    data: {
      name,
    },
    messageId: 'pageInUi',
    node,
  });
};

/**
 * Reports the view components of a `ui/` module named like a page, by their binding or by the `name` their
 * `Html.component` gives.
 */
const checkUi = (context: Context, program: ESTree.Program) => {
  Array.forEach(componentBindings(program), (binding) => {
    checkUiName(context, binding.name, binding);
  });
  Array.forEach(definitionNames(program), (literal) => {
    checkUiName(context, literal.value, literal);
  });
};

/**
 * Reports a page module that defines no `Html.component` named `…Page`.
 */
const checkPageRoot = (context: Context, program: ESTree.Program) => {
  if (
    Array.some(definitionNames(program), (literal) => {
      return isPageName(literal.value);
    })
  ) {
    return;
  }

  context.report({
    messageId: 'missingPage',
    node: program,
  });
};

/**
 * Whether a module may import a page: a test, or a module of the app or of a page.
 */
const mayImportPages = (place: PagePlace): boolean => {
  return (
    place.isTest ||
    Array.some(PAGE_IMPORTERS, (directory) => {
      return Array.contains(place.sourceDirectories, directory);
    })
  );
};

/**
 * Keeps a feature's pages apart from its view components: the root module of a page (`pages/<name>-page/<name>-page.ts`)
 * defines an `Html.component` named `…Page`; no component in a `ui/` directory of the source is named `…Page`; and only
 * the tests, the app (its shell and route table) and the pages themselves import a module in a `pages/` directory, so a
 * view component never reaches up into a page.
 */
export const pagePlacement = defineRule({
  create: (context) => {
    const place = pagePlace(context.filename);
    const isImportAllowed = mayImportPages(place);

    return {
      ImportDeclaration: (node) => {
        if (isImportAllowed || !PAGE_SPECIFIER.test(node.source.value)) {
          return;
        }

        context.report({
          data: {
            source: node.source.value,
          },
          messageId: 'pageImport',
          node: node.source,
        });
      },
      Program: (node) => {
        if (!place.isTest && Array.contains(place.sourceDirectories, UI)) {
          checkUi(context, node);
        }

        if (place.isPageRoot) {
          checkPageRoot(context, node);
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Keep pages in `pages/`, named `…Page`, and out of the reach of view components.',
    },
    messages: {
      missingPage: 'A page module defines its page: an `Html.component` named `…Page`, after the module.',
      pageImport: '`{{source}}` is a page; only the app, the tests and other pages import a page. Move what this module needs from it into `ui/` or `lib/`.',
      pageInUi: '`{{name}}` is named like a page in `ui/`. A page lives in `pages/<name>-page/`; name a view component for what it draws.',
    },
    type: 'suggestion',
  },
});
