import { unindent } from '@microeinhundert/effect-kit';
import { Effect, pipe, Result, Schema, String } from 'effect';
import { Url } from 'effect/http';
import type { Plugin } from 'vite';

import { CHAT_FILES_PREFIX } from '#src/features/stand-in/lib/fake-chat-files-routes.ts';
import { COMMONS_PREFIX, OPENVERSE_PREFIX } from '#src/features/stand-in/lib/fake-snapshot-provider-routes.ts';

/**
 * The Site's Worker entry, whose module the redirect is installed ahead of.
 */
const WORKER_ENTRY_SUFFIX = '/src/app/worker.ts';

/**
 * The Vite environment the Site's Worker runs in (`viteEnvironment` in the Site's `vite.config.ts`).
 */
const WORKER_ENVIRONMENT = 'server';

/**
 * What the plugin reads of a Vite environment: its name.
 */
interface NamedEnvironment {
  readonly name: string;
}

/**
 * Name of the virtual module that installs the redirect, and the id Vite resolves it to.
 */
const INSTALLER = {
  id: '\0virtual:browser-tests/outbound-redirects',
  name: 'virtual:browser-tests/outbound-redirects',
};

/**
 * The module that builds the redirecting `fetch`, as the path Vite loads it from in this package.
 */
const REDIRECTED_FETCH_MODULE = Result.getOrThrow(Url.fromString('outbound-redirects.ts', import.meta.url)).pathname;

/**
 * The hosts the Worker calls and where the stand-in answers them: BFL at the root, chat attachments, the Commons API
 * and the Openverse API below their prefixes.
 */
const REDIRECTS = [
  {
    hostSuffix: 'bfl.ai',
    pathPrefix: '',
  },
  {
    hostSuffix: 'oaiusercontent.com',
    pathPrefix: CHAT_FILES_PREFIX,
  },
  {
    hostSuffix: 'commons.wikimedia.org',
    pathPrefix: COMMONS_PREFIX,
  },
  {
    hostSuffix: 'api.openverse.org',
    pathPrefix: OPENVERSE_PREFIX,
  },
];

/**
 * Writes a value into generated source as a JSON literal.
 */
const encodeLiteral = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Source of the installer: it replaces the Worker's global `fetch` before the application loads.
 */
const installerSource = Effect.fnUntraced(function* (standInOrigin: string) {
  const module = yield* encodeLiteral(REDIRECTED_FETCH_MODULE);

  const redirects = yield* encodeLiteral({
    redirects: REDIRECTS,
    standInOrigin,
  });

  return unindent`
    import { redirectedFetch } from ${module};
    globalThis.fetch = redirectedFetch(globalThis.fetch, ${redirects});
  `;
});

/**
 * Resolves the installer's name to its virtual module id, and leaves every other import to Vite.
 */
const resolveInstaller = (source: string) => {
  if (source !== INSTALLER.name) {
    return null;
  }

  return INSTALLER.id;
};

/**
 * A Vite plugin for the Site's dev server that sends the Worker's outbound requests to the stand-in at the given
 * origin: it prepends an import of the installer to the Worker entry, so the Site's source stays as it ships.
 */
export const outboundRedirectPlugin = Effect.fnUntraced(function* (standInOrigin: string) {
  const installer = yield* installerSource(standInOrigin);
  const installerImport = `import ${yield* encodeLiteral(INSTALLER.name)};\n`;

  const plugin = {
    applyToEnvironment: (environment: NamedEnvironment) => {
      return environment.name === WORKER_ENVIRONMENT;
    },
    load: (modulePath: string) => {
      if (modulePath !== INSTALLER.id) {
        return null;
      }

      return installer;
    },
    name: 'browser-tests:outbound-redirects',
    resolveId: resolveInstaller,
    transform: (code: string, modulePath: string) => {
      if (!pipe(modulePath, String.endsWith(WORKER_ENTRY_SUFFIX))) {
        return null;
      }

      return {
        code: String.concat(installerImport, code),
        map: null,
      };
    },
  } as const satisfies Plugin;

  return plugin;
});
