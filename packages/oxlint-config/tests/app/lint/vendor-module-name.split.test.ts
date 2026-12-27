import { vendorModuleName } from '#src/app/lint/vendor-module-name.ts';
import { unindented } from '#src/shared/lib/rule-scaffold.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

// The modules this rule was written for, reduced: code that fetches any plugin, tied to one vendor by its messages and
// its paths, and the same modules once the plugin is a value they are given.

/**
 * The download, tied to the vendor by the message of its failure.
 */
const TIED_DOWNLOAD = unindented(`
      import { PluginUnreachable } from '#src/features/plugin/model/plugin-failures.ts';
      import type { PluginArchive } from '#src/features/plugin/model/sentry-plugin.ts';

      const unreachable = (address: string, reason: string) => {
        return PluginUnreachable.make({
          message: \`Sentry's plugin could not be fetched from \${address}: \${reason}.\`,
        });
      };

      export const downloadArchive = Effect.fn('downloadArchive')(function* (archive: PluginArchive) {
        return yield* unreachable(archive.address, 'it was silent');
      });
`);

/**
 * The download of any plugin.
 */
const GENERIC_DOWNLOAD = unindented(`
      import { PluginUnreachable } from '#src/features/plugin/model/plugin-failures.ts';
      import { type PluginPin, pluginTitle } from '#src/features/plugin/model/plugin-pin.ts';

      const unreachable = (pin: PluginPin, reason: string) => {
        return PluginUnreachable.make({
          message: \`Could not fetch \${pluginTitle(pin)} from \${pin.address}: \${reason}.\`,
        });
      };

      export const downloadArchive = Effect.fn('downloadArchive')(function* (pin: PluginPin) {
        return yield* unreachable(pin, 'it was silent');
      });
`);

/**
 * The programs that unpack and patch, tied to the vendor by the message of their failure.
 */
const TIED_TOOLS = unindented(`
      const run = Effect.fnUntraced(function* (program: string, args: readonly string[]) {
        const { exitCode, output } = yield* runTool(program, args);

        if (exitCode !== 0) {
          return yield* PluginUnusable.make({
            message: \`Sentry's plugin could not be set up: \${program} ended with \${exitCode}; \${output}\`,
          });
        }
      });

      export const applyPatch = (patch: string, folder: string) => {
        return run('/usr/bin/patch', ['-p1', '-d', folder, '-i', patch]);
      };
`);

/**
 * The programs for any plugin.
 */
const GENERIC_TOOLS = unindented(`
      const run = Effect.fnUntraced(function* (pin: PluginPin, program: string, args: readonly string[]) {
        const { exitCode, output } = yield* runTool(program, args);

        if (exitCode !== 0) {
          return yield* PluginUnusable.make({
            message: \`Could not set up \${pluginTitle(pin)}: \${program} ended with \${exitCode}; \${output}\`,
          });
        }
      });

      export const applyPatch = (pin: PluginPin, patch: string, folder: string) => {
        return run(pin, '/usr/bin/patch', ['-p1', '-d', folder, '-i', patch]);
      };
`);

/**
 * The setup, tied to the vendor by its paths alone.
 */
const TIED_SETUP = unindented(`
      import { KEPT_ENTRIES } from '#src/features/plugin/model/sentry-plugin.ts';

      const placesBelow = (path: Path.Path, root: string) => {
        const arrival = path.join(root, 'Intermediate/SentryPlugin');

        return {
          arrival,
          folder: path.join(root, 'Plugins/Sentry'),
          patch: path.join(root, 'tooling/sentry/sentry-unreal.patch'),
          unpacked: path.join(arrival, 'Sentry'),
        };
      };

      export const fetchPlugin = (path: Path.Path, root: string) => {
        return unpackEntries(placesBelow(path, root), KEPT_ENTRIES);
      };
`);

/**
 * The setup of any plugin, with a vendor in a comment.
 */
const GENERIC_SETUP = unindented(`
      const placesOf = (path: Path.Path, root: string, { name, patch }: PluginPin) => {
        const arrival = path.join(root, 'Intermediate', \`\${name}Plugin\`);

        return {
          arrival,
          folder: path.join(root, 'Plugins', name),
          patch: path.join(root, patch),
          unpacked: path.join(arrival, name),
        };
      };

      /**
       * Puts a plugin (Sentry's, say) where the engine finds it.
       */
      export const fetchPlugin = (path: Path.Path, root: string, pin: PluginPin) => {
        return unpackEntries(placesOf(path, root, pin), pin.entries);
      };
`);

ruleTester.run('house/vendor-module-name', vendorModuleName, {
  invalid: [
    {
      code: TIED_DOWNLOAD,
      errors: [
        {
          message:
            "`Sentry's plugin could not be fetched from ` ties this module to Sentry, which neither its file name nor a folder below `src/` says. Keep what works for any vendor here and take Sentry's part (commands, addresses, paths, wording) as values from a module named for Sentry, or name this module for Sentry where all of it is Sentry's.",
        },
      ],
      filename: 'src/features/plugin/api/plugin-download.ts',
      name: 'a download with the vendor in the message of its failure',
    },
    {
      code: TIED_TOOLS,
      errors: [
        {
          data: {
            text: "Sentry's plugin could not be set up: ",
            vendor: 'Sentry',
          },
          messageId: 'vendorUnnamed',
        },
      ],
      filename: 'src/features/plugin/api/plugin-tools.ts',
      name: 'programs with the vendor in the message of their failure',
    },
    {
      code: TIED_SETUP,
      errors: [
        {
          data: {
            text: 'Intermediate/SentryPlugin',
            vendor: 'Sentry',
          },
          line: 4,
          messageId: 'vendorUnnamed',
        },
        {
          data: {
            text: 'tooling/sentry/sentry-unreal.patch',
            vendor: 'Unreal',
          },
          line: 9,
          messageId: 'vendorUnnamed',
        },
      ],
      filename: 'src/features/plugin/lib/fetch-plugin.ts',
      name: 'a setup with vendors in its paths, each reported once, where it comes first',
    },
  ],
  valid: [
    {
      code: GENERIC_DOWNLOAD,
      filename: 'src/features/plugin/api/plugin-download.ts',
      name: 'the download of any plugin',
    },
    {
      code: GENERIC_TOOLS,
      filename: 'src/features/plugin/api/plugin-tools.ts',
      name: 'the programs for any plugin',
    },
    {
      code: GENERIC_SETUP,
      filename: 'src/features/plugin/lib/fetch-plugin.ts',
      name: 'the setup of any plugin, with the vendor in a comment',
    },
    {
      code: "export const SENTRY_PLUGIN = { address: 'https://sentry.io/plugin.zip', name: 'Sentry' };",
      filename: 'src/features/plugin/model/sentry-plugin.ts',
      name: 'the plugin itself, in a module that says the vendor',
    },
  ],
});
