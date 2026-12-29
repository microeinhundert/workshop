import { NodeServices } from '@effect/platform-node';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Record, Schema } from 'effect';
import type { Plugin } from 'vite-plus';

import { coveredRelease } from '#src/app/vite/covered-release.ts';
import { repositoryLink } from '#src/app/vite/repository-link.ts';
import type { SiteLocation } from '#src/app/vite/site-location.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';
import { CoveredRelease } from '#src/shared/model/covered-release.ts';

/**
 * The import name of the module that tells the shell's app which project it builds.
 */
const MODULE_ID = 'virtual:docs-site';

/**
 * The id Vite gives the generated module: the `\0` prefix keeps other plugins from reading it as a file.
 */
const RESOLVED_ID = `\0${MODULE_ID}`;

/**
 * A text as a JavaScript string literal.
 */
const literal = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/**
 * A covered release as a JavaScript object literal.
 */
const releaseLiteral = Schema.encodeEffect(Schema.fromJsonString(CoveredRelease));

/**
 * Where a project's sub-site is built from: the module that exports its contribution, where the sub-site is served,
 * the project's profile, which names the package its docs document, and the repository's root, whose manifest names the
 * repository the pages link and whose workspaces hold that package.
 */
export interface DocsSite {
  readonly contributionModule: string;
  readonly location: SiteLocation;
  readonly profile: DocsProfile;
  readonly repositoryRoot: string;
}

/**
 * The id Vite loads the module by, none for any other import.
 */
export const resolveSiteModule = (moduleName: string) => {
  return Option.liftPredicate(RESOLVED_ID, () => {
    return moduleName === MODULE_ID;
  });
};

/**
 * The exports that say where the project's sub-site and the Storybook are served.
 */
const placeExports = Effect.fn('placeExports')(function* ({ base, project, storybookBase, storybookUrl, url }: SiteLocation) {
  const values = {
    PROJECT: project,
    SITE_BASE: base,
    SITE_URL: url,
    STORYBOOK_BASE: storybookBase,
    STORYBOOK_URL: storybookUrl,
  };

  const lines = yield* Effect.forEach(
    Record.toEntries(values),
    ([name, value]) => {
      return Effect.map(literal(value), (text) => {
        return `export const ${name} = ${text};`;
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.join(lines, '\n');
});

/**
 * An optional value as a JavaScript literal, written by the given encoder: `undefined` for none.
 */
const literalOrUndefined = <Value, Failure>(value: Option.Option<Value>, encode: (present: Value) => Effect.Effect<string, Failure>) => {
  return Option.match(value, {
    onNone: () => {
      return Effect.succeed('undefined');
    },
    onSome: encode,
  });
};

/**
 * The source of `virtual:docs-site`: the project's contribution, what the app reads of it by name, the place its
 * sub-site is served, the repository the pages link and the release the docs cover (each `undefined` for none), which
 * the app imports instead of importing a project, so the shell's source names none. None for any other module id.
 */
export const loadSiteModule = Effect.fn('loadSiteModule')(function* (site: DocsSite, moduleName: string) {
  if (moduleName !== RESOLVED_ID) {
    return Option.none<string>();
  }

  const contribution = yield* literal(site.contributionModule);
  const places = yield* placeExports(site.location);
  const link = yield* repositoryLink(site.repositoryRoot);
  const covered = yield* coveredRelease(site.repositoryRoot, site.profile);

  const repository = yield* literalOrUndefined(link, literal);
  const release = yield* literalOrUndefined(covered, releaseLiteral);

  return Option.some(unindent`
    import contribution from ${contribution};
    export const CONTRIBUTION = contribution;
    export const DOCS_TITLE = contribution.title;
    export const SOCIAL_CARD_ALT = contribution.socialCard.alt;
    export const SOCIAL_CARD_SVG = contribution.socialCard.svg;
    ${places}
    export const REPOSITORY_URL = ${repository};
    export const RELEASE = ${release};
  `);
});

/**
 * The Vite plugin that serves `virtual:docs-site` for the project being built. Vite calls its hooks outside any
 * application runtime, so `load` starts its own effect on Node's services and hands Vite the promise it awaits.
 */
export const docsSitePlugin = (site: DocsSite): Plugin => {
  return {
    load: (moduleName) => {
      return loadSiteModule(site, moduleName).pipe(Effect.map(Option.getOrNull), Effect.provide(NodeServices.layer), Effect.runPromise);
    },
    name: 'docs-site',
    resolveId: (moduleName) => {
      return Option.getOrNull(resolveSiteModule(moduleName));
    },
  };
};
