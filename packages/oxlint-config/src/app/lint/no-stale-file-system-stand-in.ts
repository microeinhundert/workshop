import { Array, HashMap, HashSet, Option } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isFileSystemService } from '../../shared/lib/effect/file-system-calls.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * The methods `FileSystem.make` derives, by the core method each reads:
 * a spread of a file system keeps them on the implementation it copies.
 */
const DERIVED_BY_CORE = HashMap.make<readonly (readonly [string, readonly string[]])[]>(
  ['access', ['exists']],
  ['open', ['sink', 'stream']],
  ['readDirectoryEntries', ['glob']],
  ['readFile', ['readFileString']],
  ['readLink', ['glob']],
  ['stat', ['glob']],
  ['writeFile', ['writeFileString']],
);

/**
 * The derived methods themselves.
 */
const DERIVED = HashSet.make('exists', 'glob', 'readFileString', 'sink', 'stream', 'writeFileString');

/**
 * A method an object literal gives a file system: its name, and the property that gives it.
 */
interface Override {
  readonly method: string;
  readonly property: ESTree.Node;
}

/**
 * The methods an object literal gives beside what it spreads.
 */
const overridesOf = (literal: ESTree.ObjectExpression): readonly Override[] => {
  return Array.flatMap(literal.properties, (property) => {
    if (property.type !== 'Property') {
      return [];
    }

    return Array.map(Option.toArray(staticKeyName(property)), (method) => {
      return {
        method,
        property,
      };
    });
  });
};

/**
 * Whether an object literal spreads the `fileSystem` service.
 */
const spreadsFileSystem = (literal: ESTree.ObjectExpression): boolean => {
  return Array.some(Array.filter(literal.properties, isNodeOfType('SpreadElement')), ({ argument }) => {
    return isFileSystemService(argument);
  });
};

/**
 * Whether an object literal is the argument of `FileSystem.make`, which builds every derived method over it.
 */
const isMade = (references: References, literal: ESTree.ObjectExpression): boolean => {
  const { parent } = literal;

  return parent.type === 'CallExpression' && isReferenceTo(references, parent.callee, ['FileSystem.make']);
};

/**
 * Whether no derived method has to be built again for a method: it is no derived one itself, and none reads it.
 */
const isReadByNone = ({ method }: Override): boolean => {
  return !HashSet.has(DERIVED, method) && !HashMap.has(DERIVED_BY_CORE, method);
};

/**
 * Reports each derived method given to `FileSystem.make`, which builds it again and drops the one it was given, and
 * the call itself where it replaces only methods no derived one reads, so that it builds again what the spread holds.
 */
const reportMade = (context: Context, overrides: readonly Override[], literal: ESTree.ObjectExpression) => {
  Array.forEach(overrides, ({ method, property }) => {
    if (HashSet.has(DERIVED, method)) {
      context.report({
        data: {
          method,
        },
        messageId: 'discarded',
        node: property,
      });
    }
  });

  // Every property but the one spread has to be a method the rule can name: a second spread or a computed key may
  // hold a core method, whose derived ones `FileSystem.make` then has to build.
  const isWhollyKnown = literal.properties.length === overrides.length + 1;

  if (isWhollyKnown && Array.isReadonlyArrayNonEmpty(overrides) && Array.every(overrides, isReadByNone)) {
    context.report({
      data: {
        methods: Array.join(
          Array.map(overrides, ({ method }) => {
            return method;
          }),
          '` and `',
        ),
      },
      messageId: 'needless',
      node: literal.parent,
    });
  }
};

/**
 * Reports each core method whose derived methods the literal leaves on the file system it spreads.
 */
const reportStale = (context: Context, overrides: readonly Override[]) => {
  const given = Array.map(overrides, ({ method }) => {
    return method;
  });

  Array.forEach(overrides, ({ method, property }) => {
    const derived = Option.getOrElse(HashMap.get(DERIVED_BY_CORE, method), Array.empty<string>);
    const stale = Array.difference(derived, given);

    if (Array.isReadonlyArrayNonEmpty(stale)) {
      context.report({
        data: {
          derived: Array.join(stale, '` and `'),
          method,
        },
        messageId: 'stale',
        node: property,
      });
    }
  });
};

/**
 * Bans a stand-in file system that spreads the real one and replaces a core method alone. Six methods of a
 * `FileSystem` (`exists`, `glob`, `readFileString`, `sink`, `stream`, `writeFileString`) are closures over the core
 * methods of the system that made them, so after a spread they never call the replaced one, and a test passes without
 * reaching its stand-in. Test-kit's `overridingFileSystem` rebuilds them. A core method no derived one reads
 * (`remove`, `rename`) and a derived method overridden itself lose nothing in a spread and are left alone. It bans a
 * derived method given to `FileSystem.make` too, which builds all six again and drops it, and a `FileSystem.make` over
 * a spread that replaces only methods no derived one reads: it builds again what the spread already holds.
 */
export const noStaleFileSystemStandIn = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ObjectExpression: (node) => {
        if (!spreadsFileSystem(node)) {
          return;
        }

        const report = isMade(references, node) ? reportMade : reportStale;

        report(context, overridesOf(node), node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a stand-in that spreads a FileSystem and replaces a core method its derived methods then never call.',
    },
    messages: {
      discarded: '`FileSystem.make` builds `{{method}}` again over the core methods and drops the one given here. Override it over the result: `{ ...FileSystem.make({ … }), {{method}} }`.',
      needless: '`FileSystem.make` rebuilds the derived methods here for nothing: none of them reads `{{methods}}`, so those the spread holds are as good. Write the object alone: `FileSystem.FileSystem.of({ ...fileSystem, … })`.',
      stale:
        'This replaces `{{method}}`, but the spread keeps `{{derived}}` on the file system it copies, which never calls the replacement, so a test can pass without reaching it. Build the stand-in with `overridingFileSystem(fileSystem, { {{method}} })` of `@microeinhundert/test-kit`, which rebuilds what reads the method; a package out of its reach gives `{{derived}}` itself.',
    },
    type: 'problem',
  },
});
