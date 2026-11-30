import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@studio/effect-kit';
import { Array, Effect, FileSystem, Function, Match, MutableHashSet, Option, Path, pipe, Predicate, Record, Result, String, Tuple } from 'effect';
import { Url } from 'effect/http';
import { type CallExpression, type Expression, type IdentifierName, type ObjectExpression, parseSync, type PrivateIdentifier, type Program, type Span, type VariableDeclaration, Visitor } from 'oxc-parser';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The app shell module that renders the page of every route, relative to the Site.
 */
const APP_SHELL = 'src/app/ui/studio-app/studio-app-content.ts';

/**
 * The specifier prefix of a page module, and the folder it stands for.
 */
const PAGE_SPECIFIER = '#src/pages/';

/**
 * The folder of the pages, relative to the Site.
 */
const PAGES_FOLDER = 'src/pages';

/**
 * The routes that render the page of another route, by the route whose page they render: `/` renders the library's
 * page, `/actions/connection` the connection page and `/snapshots/favorites`, `/snapshots/collections` and `/snapshots/collections/:collectionId` the Snapshot Finder's, so each of those pages sits in the folder of the route it is
 * named after.
 */
const SHARED_PAGES = LookupTable.make({
  ConnectionAnswer: 'Connection',
  Home: 'Library',
  SnapshotCollection: 'Snapshots',
  SnapshotCollections: 'Snapshots',
  SnapshotFavorites: 'Snapshots',
});

/**
 * Every route that renders a page, with its path: each route of `StudioRoute` but its catch-all.
 */
const PAGE_ROUTES = Array.filterMap(Record.toEntries(StudioRoute.routes), ([route, { path }]) => {
  if (route === StudioRoute.catchAll) {
    return Result.failVoid;
  }

  return Result.succeed({
    path,
    route,
  });
});

/**
 * The routes whose page is named after them, so its folder is their URL.
 */
const OWN_ROUTES = Array.filter(PAGE_ROUTES, ({ route }) => {
  return !LookupTable.isKey(SHARED_PAGES)(route);
});

/**
 * Each route that shares a page, with the route whose page it renders.
 */
const SHARED_ROUTES = Array.map(Record.toEntries(SHARED_PAGES.entries), ([route, owner]) => {
  return {
    owner,
    route,
  };
});

/**
 * Whether a path segment is static: it is neither empty nor a param (`:id`) nor the wildcard (`*`).
 */
const isStaticSegment: Predicate.Predicate<string> = pipe(String.isNonEmpty, Predicate.and(Predicate.not(String.startsWith(':'))), Predicate.and(Predicate.not(String.startsWith('*'))));

/**
 * The folder below `src/pages` that a route's path names: its static segments, without its params and wildcard.
 */
const urlFolder = (path: string) => {
  const segments = pipe(path, String.split('/'), Array.filter(isStaticSegment));

  return Array.join([PAGES_FOLDER, ...segments], '/');
};

/**
 * Every call of a program, in no order.
 */
const callsOf = (program: Program): readonly CallExpression[] => {
  const calls = MutableHashSet.empty<CallExpression>();

  new Visitor({
    CallExpression: (call) => {
      MutableHashSet.add(calls, call);
    },
  }).visit(program);

  return Array.fromIterable(calls);
};

/**
 * The name a call's callee is, when it is a plain identifier.
 */
const calleeName = (call: CallExpression): Option.Option<string> => {
  return Match.value(call.callee).pipe(
    Match.discriminator('type')('Identifier', (callee) => {
      return Option.some(callee.name);
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether an expression is the identifier of a name.
 */
const isNamed = (node: Expression | IdentifierName | PrivateIdentifier, name: string) => {
  return node.type === 'Identifier' && node.name === name;
};

/**
 * Whether a call is `StudioRoute.match(route, cases)`.
 */
const isRouteMatch = (call: CallExpression) => {
  return Match.value(call.callee).pipe(
    Match.discriminator('type')('MemberExpression', ({ object, property }) => {
      return isNamed(object, 'StudioRoute') && isNamed(property, 'match');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The case of one property of the cases a `StudioRoute.match` passes: the route it names and the expression it renders.
 */
const routeCase = (property: ObjectExpression['properties'][number]): readonly (readonly [string, Expression])[] => {
  if (property.type !== 'Property' || property.key.type !== 'Identifier') {
    return assert.fail(`StudioRoute.match in ${APP_SHELL} must list its routes as plain \`Route: expression\` properties: this test reads no spread or computed key`);
  }

  return [Tuple.make(property.key.name, property.value)];
};

/**
 * The cases a `StudioRoute.match` call passes, by route.
 */
const matchCases = (match: CallExpression): readonly (readonly [string, Expression])[] => {
  const cases = Array.get(match.arguments, 1);

  if (Option.isNone(cases) || cases.value.type !== 'ObjectExpression') {
    return [];
  }

  return Array.flatMap(cases.value.properties, routeCase);
};

/**
 * The cases of the shell's `StudioRoute.match`, by route: the expression each route renders.
 */
const routeCases = (calls: readonly CallExpression[]): readonly (readonly [string, Expression])[] => {
  return Array.flatMap(Array.filter(calls, isRouteMatch), matchCases);
};

/**
 * The page modules the shell imports, by the name of the page each one defines, relative to the Site.
 */
const pageImports = (
  program: Program,
): {
  readonly [key: string]: string;
} => {
  return Record.fromEntries(
    Array.flatMap(program.body, (statement) => {
      if (statement.type !== 'ImportDeclaration' || !pipe(statement.source.value, String.startsWith(PAGE_SPECIFIER))) {
        return [];
      }

      const module = `${PAGES_FOLDER}/${pipe(statement.source.value, String.slice(PAGE_SPECIFIER.length))}`;

      return Array.map(statement.specifiers, (specifier) => {
        return Tuple.make(specifier.local.name, module);
      });
    }),
  );
};

/**
 * Whether a top-level statement declares variables.
 */
const isVariableDeclaration = (statement: Program['body'][number]): statement is VariableDeclaration => {
  return statement.type === 'VariableDeclaration';
};

/**
 * The value each top-level `const` of the shell is bound to, by its name.
 */
const topLevelValues = (
  program: Program,
): {
  readonly [key: string]: Span;
} => {
  const declarators = Array.flatMap(Array.filter(program.body, isVariableDeclaration), (statement: VariableDeclaration) => {
    return statement.declarations;
  });

  return Record.fromEntries(
    Array.flatMap(declarators, (declarator) => {
      if (declarator.id.type !== 'Identifier' || Predicate.isNull(declarator.init)) {
        return [];
      }

      return [Tuple.make(declarator.id.name, declarator.init)];
    }),
  );
};

/**
 * The source a route's case renders from: the case's expression, and the helper it calls, when it calls one of the
 * shell's own (`libraryPageIn(h)`).
 */
const caseSpans = (helpers: { readonly [key: string]: Span }, rendered: Expression): readonly Span[] => {
  const helper = Match.value(rendered).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.flatMap(calleeName(call), (name) => {
        return Record.get(helpers, name);
      });
    }),
    Match.orElse(Option.none<Span>),
  );

  return [rendered, ...Option.toArray(helper)];
};

/**
 * Whether a call lies inside one of the spans.
 */
const isWithin = (spans: readonly Span[]) => {
  return (call: CallExpression) => {
    return Array.some(spans, (span) => {
      return call.start >= span.start && call.end <= span.end;
    });
  };
};

/**
 * The root module of the page each route of the shell renders, by route, read from the shell's `StudioRoute.match`.
 */
const renderedPages = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString('../..', import.meta.url));
  const site = yield* path.fromFileUrl(url);
  const source = yield* fileSystem.readFileString(path.resolve(site, APP_SHELL));
  const { program } = parseSync(APP_SHELL, source);
  const calls = callsOf(program);
  const pages = pageImports(program);
  const helpers = topLevelValues(program);

  return Record.fromEntries(
    Array.flatMap(routeCases(calls), ([route, rendered]) => {
      const pageCalls = Array.filter(calls, isWithin(caseSpans(helpers, rendered)));

      return Array.flatMap(pageCalls, (call) => {
        return pipe(
          calleeName(call),
          Option.flatMap((name) => {
            return Record.get(pages, name);
          }),
          Option.map((module) => {
            return Tuple.make(route, module);
          }),
          Option.toArray,
        );
      });
    }),
  );
});

/**
 * The folder a page's root module sits in, above its component directory: `src/pages/groups` for
 * `src/pages/groups/group-page/group-page.ts`.
 */
const pageFolder = (path: Path.Path, module: string) => {
  return path.dirname(path.dirname(module));
};

layer(NodeServices.layer)('Page folders', (it) => {
  it.effect('renders a page at every route of StudioRoute but its catch-all', () => {
    return Effect.gen(function* () {
      const pages = yield* renderedPages;

      assert.sameMembers(
        [...Record.keys(pages)],
        Array.map(PAGE_ROUTES, ({ route }) => {
          return route;
        }),
      );
    });
  });

  it.effect.each(OWN_ROUTES)("keeps the page of $route in the folder of its URL's static segments", ({ path: url, route }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const pages = yield* renderedPages;
      const module = yield* Effect.fromOption(Record.get(pages, route));

      assert.strictEqual(pageFolder(path, module), urlFolder(url));
    });
  });

  it.effect.each(SHARED_ROUTES)('renders at $route the page of $owner', ({ owner, route }) => {
    return Effect.gen(function* () {
      const pages = yield* renderedPages;

      assert.deepStrictEqual(Record.get(pages, route), Record.get(pages, owner));
    });
  });
});
