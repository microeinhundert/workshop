import { assert, describe, it } from '@effect/vitest';

import { vitePluginNaming } from '#src/app/lint/vite-plugin-naming.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The import of Vite's plugin type every case starts with.
 */
const IMPORT_PLUGIN = "import type { Plugin } from 'vite-plus';\n";

/**
 * A factory of one plugin named after it, `site-clock`.
 */
const CLOCK_PLUGIN = `${IMPORT_PLUGIN}export const siteClockPlugin = (): Plugin => {\n  return { name: 'site-clock' };\n};\n`;

/**
 * A combining factory whose private sub-plugins have the given names.
 */
const devToolsPlugin = (defines: string, server: string) => {
  return `${IMPORT_PLUGIN}const definesPlugin = (): Plugin => {\n  return { name: '${defines}' };\n};\nconst serverPlugin = (): Plugin => {\n  return { name: '${server}' };\n};\nexport const siteDevToolsPlugin = (): readonly Plugin[] => {\n  return [definesPlugin(), serverPlugin()];\n};\n`;
};

/**
 * A factory whose building runs effects, its plugin of the given name checked with `satisfies`.
 */
const redirectPlugin = (name: string) => {
  return `import type { Plugin } from 'vite';\nexport const outboundRedirectPlugin = Effect.fnUntraced(function* (origin: string) {\n  const plugin = { name: '${name}' } as const satisfies Plugin;\n\n  return plugin;\n});\n`;
};

/**
 * The folder of a package's Vite plugins.
 */
const VITE_FOLDER = 'src/app/vite';

describe('house/vite-plugin-naming', () => {
  it('says what makes a function a plugin factory and how to write one that returns several plugins', () => {
    const message = messageOf(vitePluginNaming, 'factoryName');

    assert.include(message, 'return type names Vite’s `Plugin`');
    assert.include(message, '`readonly Plugin[]`');
  });

  ruleTester.run('house/vite-plugin-naming', vitePluginNaming, {
    invalid: [
      {
        code: `${IMPORT_PLUGIN}export const siteClock = (): Plugin => {\n  return { name: 'site-clock' };\n};\n`,
        errors: [
          {
            data: {
              factory: 'siteClock',
            },
            messageId: 'factoryName',
          },
        ],
        filename: `${VITE_FOLDER}/site-clock.ts`,
        name: 'a factory not named <name>Plugin',
      },
      {
        code: `${IMPORT_PLUGIN}const serverPlugin = (): Plugin => {\n  return { name: 'site-devtools-server' };\n};\nexport const siteDevTools = (): readonly Plugin[] => {\n  return [serverPlugin()];\n};\n`,
        errors: [
          {
            data: {
              factory: 'siteDevTools',
            },
            messageId: 'factoryName',
          },
        ],
        filename: `${VITE_FOLDER}/site-devtools.ts`,
        name: 'a misnamed combining factory, whose private plugins wait for its name',
      },
      {
        code: CLOCK_PLUGIN,
        errors: [
          {
            data: {
              factory: 'siteClockPlugin',
              module: 'site-clock-plugin.ts',
            },
            messageId: 'moduleName',
          },
        ],
        filename: `${VITE_FOLDER}/site-clock.ts`,
        name: 'a module not named after its factory',
      },
      {
        code: CLOCK_PLUGIN,
        errors: [
          {
            data: {
              factory: 'siteClockPlugin',
            },
            messageId: 'moduleFolder',
          },
        ],
        filename: 'src/shared/lib/site-clock-plugin.ts',
        name: 'a factory outside app/vite/ and app/',
      },
      {
        code: `${IMPORT_PLUGIN}export const siteClockPlugin = (): Plugin => {\n  return { name: 'clock' };\n};\n`,
        errors: [
          {
            data: {
              expected: 'site-clock',
              name: 'clock',
            },
            messageId: 'pluginName',
          },
        ],
        filename: `${VITE_FOLDER}/site-clock-plugin.ts`,
        name: 'a plugin not named after its factory',
      },
      {
        code: redirectPlugin('browser-tests:outbound-redirects'),
        errors: [
          {
            data: {
              expected: 'outbound-redirect',
              name: 'browser-tests:outbound-redirects',
            },
            messageId: 'pluginName',
          },
        ],
        filename: `${VITE_FOLDER}/outbound-redirect-plugin.ts`,
        name: 'a plugin an effectful factory builds, not named after it',
      },
      {
        code: devToolsPlugin('site-dev-tools-defines', 'site-devtools-server'),
        errors: [
          {
            data: {
              expected: 'site-dev-tools',
              name: 'site-devtools-server',
            },
            messageId: 'subPluginName',
          },
        ],
        filename: `${VITE_FOLDER}/site-dev-tools-plugin.ts`,
        name: 'a private sub-plugin not named after the factory and its role',
      },
      {
        code: devToolsPlugin('site-dev-tools', 'site-dev-tools-server'),
        errors: [
          {
            data: {
              expected: 'site-dev-tools',
              name: 'site-dev-tools',
            },
            messageId: 'subPluginName',
          },
        ],
        filename: `${VITE_FOLDER}/site-dev-tools-plugin.ts`,
        name: 'a private sub-plugin without a role',
      },
      {
        code: `${IMPORT_PLUGIN}export const siteCSSPlugin = (): Plugin => {\n  return { name: 'site-c-s-s' };\n};\n`,
        errors: [
          {
            data: {
              factory: 'siteCSSPlugin',
              module: 'site-css-plugin.ts',
            },
            messageId: 'moduleName',
          },
          {
            data: {
              expected: 'site-css',
              name: 'site-c-s-s',
            },
            messageId: 'pluginName',
          },
        ],
        filename: `${VITE_FOLDER}/site-c-s-s-plugin.ts`,
        name: 'an acronym split into letters',
      },
    ],
    valid: [
      {
        code: `${IMPORT_PLUGIN}export const parseURLPlugin = (): Plugin => {\n  return { name: 'parse-url' };\n};\n`,
        filename: `${VITE_FOLDER}/parse-url-plugin.ts`,
        name: 'an acronym as one word',
      },
      {
        code: CLOCK_PLUGIN,
        filename: `${VITE_FOLDER}/site-clock-plugin.ts`,
      },
      {
        code: devToolsPlugin('site-dev-tools-defines', 'site-dev-tools-server'),
        filename: `${VITE_FOLDER}/site-dev-tools-plugin.ts`,
      },
      {
        code: redirectPlugin('outbound-redirect'),
        filename: `${VITE_FOLDER}/outbound-redirect-plugin.ts`,
      },
      {
        code: `${IMPORT_PLUGIN}import { hostingManifestPlugin } from './hosting-manifest-plugin.ts';\nexport const sitesVitePlugin = (): readonly Plugin[] => {\n  return [hostingManifestPlugin()];\n};\n`,
        filename: 'src/app/sites-vite-plugin.ts',
        name: 'the package entry in app/',
      },
      {
        code: `${IMPORT_PLUGIN}export const siteCssModulesPlugin = (): Plugin => {\n  return patchCssModules({ exportMode: 'default' });\n};\n`,
        filename: `${VITE_FOLDER}/site-css-modules-plugin.ts`,
        name: 'a plugin a library builds keeps its name',
      },
      {
        code: `${IMPORT_PLUGIN}export const ECHO: Plugin = { name: 'echo' };\nexport const namesOf = (plugins: readonly Plugin[]) => {\n  return plugins;\n};\n`,
        filename: 'tests/helpers/echo-servers.ts',
        name: 'a plugin value and a function that only takes plugins are no factories',
      },
      {
        code: "import { definePlugin } from 'vite-plus/lint/plugins';\nexport const housePlugin = (): Plugin => {\n  return definePlugin({ meta: { name: 'house' }, rules: {} });\n};\n",
        filename: 'src/app/plugin.ts',
        name: 'a Plugin type that is not Vite’s',
      },
      {
        code: "import { type Plugin, type ViteDevServer } from 'vite-plus';\nconst [first] = plugins;\nexport const siteClockPlugin = Effect.fnUntraced(function* () {\n  return { ...base, apply: 'serve', name: 'site-clock' } satisfies Plugin;\n});\n",
        filename: `${VITE_FOLDER}/site-clock-plugin.ts`,
        name: 'other imported types, a destructured variable, a spread and a satisfies without as const',
      },
      {
        code: `${IMPORT_PLUGIN}const plugin = (): Plugin => {\n  return { name: 'loose' };\n};\n`,
        filename: 'tests/helpers/loose.ts',
        name: 'a private plugin in a module that exports no factory',
      },
    ],
  });
});
