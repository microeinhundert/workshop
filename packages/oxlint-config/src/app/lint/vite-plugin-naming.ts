import { Array, Function, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { moduleDirectories, modulePlace } from '../../shared/lib/component-files.ts';
import { pluginFactories, type PluginFactory } from '../../shared/lib/vite-plugin-factories.ts';

/**
 * The suffix of a plugin factory's name.
 */
const FACTORY_SUFFIX = 'Plugin';

/**
 * The folders a plugin factory lives in, innermost last: a package's Vite plugins, or its `app/` for the package's
 * `.` entry.
 */
const FACTORY_FOLDERS: readonly (readonly string[])[] = [['app', 'vite'], ['app']];

/**
 * Whether two lists of folder names are the same.
 */
const isSameFolders = Array.makeEquivalence(String.Equivalence);

/**
 * The reports of the rule, by message.
 */
type MessageId = 'factoryName' | 'moduleFolder' | 'moduleName' | 'pluginName' | 'subPluginName';

/**
 * One report: its message, the values of its placeholders and the node it marks.
 */
interface Finding {
  readonly data: {
    readonly [Key in string]: string;
  };
  readonly messageId: MessageId;
  readonly node: ESTree.Node;
}

/**
 * The name a factory's plugin takes: the factory's name without `Plugin`, in kebab-case, an acronym as one word
 * (`String.kebabCase`: `parse-url` of `parseURLPlugin`).
 */
const pluginNameFor = (factory: string): string => {
  return pipe(factory, String.slice(0, -FACTORY_SUFFIX.length), String.kebabCase);
};

/**
 * Whether a factory is named `<name>Plugin`.
 */
const isFactoryName = (name: string): boolean => {
  return name !== FACTORY_SUFFIX && pipe(name, String.endsWith(FACTORY_SUFFIX));
};

/**
 * Whether a module lies in one of the folders of a plugin factory.
 */
const isFactoryFolder = (filename: string): boolean => {
  const directories = moduleDirectories(filename);

  return Array.some(FACTORY_FOLDERS, (folders) => {
    return isSameFolders(Array.takeRight(directories, folders.length), folders);
  });
};

/**
 * What the module's name and folder break for an exported factory named `<name>Plugin`.
 */
const placeFindings = (filename: string, { id, name }: PluginFactory): readonly Finding[] => {
  const module = String.concat(String.kebabCase(name), '.ts');
  const isNamed = String.concat(modulePlace(filename).stem, '.ts') === module;

  const misnamed: readonly Finding[] = isNamed
    ? []
    : [
        {
          data: {
            factory: name,
            module,
          },
          messageId: 'moduleName',
          node: id,
        },
      ];

  const misplaced: readonly Finding[] = isFactoryFolder(filename)
    ? []
    : [
        {
          data: {
            factory: name,
          },
          messageId: 'moduleFolder',
          node: id,
        },
      ];

  return [...misnamed, ...misplaced];
};

/**
 * The plugins an exported factory builds that are not named after it.
 */
const pluginNameFindings = ({ name, pluginNames }: PluginFactory): readonly Finding[] => {
  const expected = pluginNameFor(name);

  return Array.flatMap(pluginNames, (plugin): readonly Finding[] => {
    if (plugin.name === expected) {
      return [];
    }

    return [
      {
        data: {
          expected,
          name: plugin.name,
        },
        messageId: 'pluginName',
        node: plugin.node,
      },
    ];
  });
};

/**
 * What an exported factory breaks: its own name, or else its module's name and folder and its plugin's name.
 */
const exportedFindings = (filename: string, factory: PluginFactory): readonly Finding[] => {
  if (!isFactoryName(factory.name)) {
    return [
      {
        data: {
          factory: factory.name,
        },
        messageId: 'factoryName',
        node: factory.id,
      },
    ];
  }

  return [...placeFindings(filename, factory), ...pluginNameFindings(factory)];
};

/**
 * Whether a private plugin is named after the module's factory and a role: `<expected>-<role>`.
 */
const isSubPluginName = (expected: string, name: string): boolean => {
  const prefix = String.concat(expected, '-');

  return pipe(name, String.startsWith(prefix)) && name.length > prefix.length;
};

/**
 * The plugins the private factories of a module build that are not named `<name>-<role>` after its exported factory.
 */
const subPluginFindings = (exported: PluginFactory, factories: readonly PluginFactory[]): readonly Finding[] => {
  const expected = pluginNameFor(exported.name);

  return pipe(
    Array.filter(factories, ({ isExported }) => {
      return !isExported;
    }),
    Array.flatMap(({ pluginNames }) => {
      return pluginNames;
    }),
    Array.flatMap((plugin): readonly Finding[] => {
      if (isSubPluginName(expected, plugin.name)) {
        return [];
      }

      return [
        {
          data: {
            expected,
            name: plugin.name,
          },
          messageId: 'subPluginName',
          node: plugin.node,
        },
      ];
    }),
  );
};

/**
 * Every finding of a module: those of each exported factory, and those of the private plugins under the first exported
 * factory named `<name>Plugin` (a misnamed one gives no name to measure them by until it is renamed).
 */
const moduleFindings = (filename: string, factories: readonly PluginFactory[]): readonly Finding[] => {
  const exported = Array.filter(factories, ({ isExported }) => {
    return isExported;
  });

  const ownFindings = Array.flatMap(exported, (factory) => {
    return exportedFindings(filename, factory);
  });

  const privateFindings = pipe(
    Array.findFirst(exported, ({ name }) => {
      return isFactoryName(name);
    }),
    Option.match({
      onNone: Function.constant([]),
      onSome: (factory) => {
        return subPluginFindings(factory, factories);
      },
    }),
  );

  return [...ownFindings, ...privateFindings];
};

/**
 * Keeps every Vite plugin factory defined and named one way: an exported function that returns `Plugin`, plugins or an
 * effect of them is named `<name>Plugin`, lives in `<name>-plugin.ts` in `app/vite/` (or `app/`, the package's `.`
 * entry), and the plugin it builds is named `<name>`; a private plugin of the module is `<name>-<role>`. A plugin a
 * library builds (a returned call) keeps the library's name. A function is a factory when its declared return type
 * names Vite's `Plugin` (also in `readonly Plugin[]` or `Effect<Plugin>`), or when it builds an object
 * `satisfies Plugin`.
 */
export const vitePluginNaming = defineRule({
  create: (context) => {
    return {
      Program: (program) => {
        const factories = pluginFactories(program, context.sourceCode.visitorKeys);

        Array.forEach(moduleFindings(context.filename, factories), (finding) => {
          context.report(finding);
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Name a Vite plugin factory `<name>Plugin` in `<name>-plugin.ts` under `app/vite/`, and its plugin `<name>`.',
    },
    messages: {
      factoryName:
        'Name the Vite plugin factory `{{factory}}` `<name>Plugin`, so the factory says what it makes. The rule treats a function as a factory when its declared return type names Vite’s `Plugin` (`Plugin`, `readonly Plugin[]` for a factory that combines several plugins, `Effect<Plugin>`) or when it builds an object `satisfies Plugin`: keep the return type and name the factory, never drop the type to get past the rule.',
      moduleFolder: 'Move the Vite plugin factory `{{factory}}` into `src/app/vite/` (or `src/app/` when it is the package’s `.` entry).',
      moduleName: 'Name the module of the Vite plugin factory `{{factory}}` after it: `{{module}}`.',
      pluginName: 'Name the plugin `{{expected}}`, the factory’s name in kebab-case without `Plugin`, not `{{name}}`.',
      subPluginName: 'Name the private plugin `{{expected}}-<role>`, after the module’s factory and what this plugin does, not `{{name}}`.',
    },
    type: 'suggestion',
  },
});
