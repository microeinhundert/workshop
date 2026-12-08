import { Array, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { staticKeyName, staticString } from '../../shared/lib/static-name.ts';

/**
 * The rule the preset already turns off for every configuration file at a package's root.
 */
const DEFAULT_EXPORT_RULE = 'import/no-default-export';

/**
 * A file the preset already exempts from the default-export rule: a configuration file at a package's root
 * (`vite.config.ts`, `react-router.config.ts`), which its tool loads as the module's default export, or a module of
 * `scripts/` or `tooling/` (`tooling/lint/kit-plugin.ts`). A glob is the preset's own definition and is left alone.
 */
const PRESET_EXEMPT_FILE = /^(?:[^/*]+\.config\.ts|(?:scripts|tooling)\/[^*]+)$/u;

/**
 * Whether a node is an object literal.
 */
const isObjectExpression = (node: ESTree.Node): node is ESTree.ObjectExpression => {
  return node.type === 'ObjectExpression';
};

/**
 * Whether a node is an array literal.
 */
const isArrayExpression = (node: ESTree.Node): node is ESTree.ArrayExpression => {
  return node.type === 'ArrayExpression';
};

/**
 * Whether a member of an object literal is a property, not a spread.
 */
const isProperty = (member: ESTree.ObjectExpression['properties'][number]): member is ESTree.ObjectProperty => {
  return member.type === 'Property';
};

/**
 * The value of the property an object literal names statically, if it has one.
 */
const propertyValue = (object: ESTree.ObjectExpression, name: string): Option.Option<ESTree.Node> => {
  return pipe(
    Array.filter(object.properties, isProperty),
    Array.findFirst((property) => {
      return Option.contains(staticKeyName(property), name);
    }),
    Option.map((property) => {
      return property.value;
    }),
  );
};

/**
 * Whether a lint override's `rules` turn the default-export rule off.
 */
const turnsDefaultExportOff = (override: ESTree.ObjectExpression): boolean => {
  return pipe(
    propertyValue(override, 'rules'),
    Option.filter(isObjectExpression),
    Option.flatMap((rules) => {
      return propertyValue(rules, DEFAULT_EXPORT_RULE);
    }),
    Option.flatMap(staticString),
    Option.exists((severity) => {
      return severity === 'off';
    }),
  );
};

/**
 * An entry of a lint override's `files` that names a file the preset already exempts.
 */
interface ExemptEntry {
  /**
   * The path the entry names.
   */
  readonly file: string;
  /**
   * The entry's literal, where the report points.
   */
  readonly node: ESTree.Node;
}

/**
 * The entry a `files` element makes, when it names a file the preset already exempts.
 */
const exemptEntry = (node: ESTree.Node): Option.Option<ExemptEntry> => {
  return pipe(
    staticString(node),
    Option.filter((file) => {
      return PRESET_EXEMPT_FILE.test(file);
    }),
    Option.map((file) => {
      return {
        file,
        node,
      };
    }),
  );
};

/**
 * The entries of a lint override's `files` that name a file the preset already exempts.
 */
const presetExemptEntries = (override: ESTree.ObjectExpression): readonly ExemptEntry[] => {
  return pipe(
    propertyValue(override, 'files'),
    Option.filter(isArrayExpression),
    Option.toArray,
    Array.flatMap((files) => {
      return files.elements;
    }),
    Array.flatMap((element) => {
      return pipe(Option.fromNullishOr(element), Option.flatMap(exemptEntry), Option.toArray);
    }),
  );
};

/**
 * Reports a lint override that turns `import/no-default-export` off for a configuration file at the package's root
 * (`files: ['vite.config.ts']`) or a module of `scripts/` or `tooling/`: the shared preset already turns it off for
 * those, since each tool loads its configuration or plugin as the module's default export, so the package's copy only
 * restates the preset.
 */
export const noRedundantConfigExemption = defineRule({
  create: (context) => {
    return {
      ObjectExpression: (node) => {
        if (!turnsDefaultExportOff(node)) {
          return;
        }

        Array.forEach(presetExemptEntries(node), ({ file, node: entry }) => {
          context.report({
            data: {
              file,
            },
            messageId: 'redundantConfigExemption',
            node: entry,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow exempting a root configuration file or a module of `scripts/` or `tooling/` from `import/no-default-export`, which the shared preset already does.',
    },
    messages: {
      redundantConfigExemption: "Remove '{{file}}' from this override: the shared preset already turns `import/no-default-export` off for every `*.config.ts` at a package's root and every module of `scripts/` and `tooling/`.",
    },
    type: 'suggestion',
  },
});
