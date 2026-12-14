import { Array, HashSet, pipe, Predicate, String } from 'effect';
import { type Node, parseSync, Visitor } from 'oxc-parser';

/**
 * The name the parser reads a module's text under: its extension makes the text TypeScript.
 */
const PARSED_AS = 'module.ts';

/**
 * The properties of `import.meta` that load nothing and resolve nothing: where the module is.
 */
const PLAIN_META_PROPERTIES = HashSet.make('dirname', 'filename');

/**
 * The names that load a module without an import, wherever they are written: Node's `require` and what makes one, the
 * read of a built-in module by its name, the registration of loader hooks, a native addon, and evaluated text.
 */
const LOADING_NAMES = HashSet.make('_load', 'createRequire', 'dlopen', 'eval', 'getBuiltinModule', 'register', 'registerHooks', 'require');

/**
 * The built-in modules that load or evaluate code by a name no import states.
 */
const LOADING_MODULES = HashSet.make('module', 'node:module', 'node:vm', 'node:worker_threads', 'vm', 'worker_threads');

/**
 * What a module's text loads, as far as its syntax tells.
 */
interface ModuleImports {
  /**
   * The specifier of every static import and re-export Node evaluates, in the order written.
   */
  readonly loaded: readonly string[];
  /**
   * What loads a module in a way no specifier states, as written, or why the text does not parse.
   */
  readonly unread: readonly string[];
}

/**
 * Reads a module's text from its syntax tree, so a comment or a text never hides or invents an import. A statement of
 * types alone (`import type`, `export type … from`) is left out, since Node erases it with its specifier; an import
 * whose names are all types stays, since Node keeps its specifier.
 */
const moduleImports = (text: string): ModuleImports => {
  const { errors, program } = parseSync(PARSED_AS, text);
  const loaded: string[] = [];
  const unread: string[] = [];
  const plainMetas: number[] = [];

  const written = ({ end, start }: Node) => {
    return pipe(text, String.slice(start, end));
  };

  const load = (kind: string | undefined, specifier: string) => {
    if (kind !== 'type') {
      loaded.push(specifier);
    }
  };

  new Visitor({
    CallExpression: (node) => {
      if (node.callee.type === 'Identifier' && node.callee.name === 'Function') {
        unread.push(written(node));
      }
    },
    ExportAllDeclaration: (node) => {
      load(node.exportKind, node.source.value);
    },
    ExportNamedDeclaration: (node) => {
      if (Predicate.isNotNull(node.source)) {
        load(node.exportKind, node.source.value);
      }
    },
    Identifier: (node) => {
      if (HashSet.has(LOADING_NAMES, node.name)) {
        unread.push(node.name);
      }
    },
    ImportDeclaration: (node) => {
      load(node.importKind, node.source.value);
    },
    ImportExpression: (node) => {
      unread.push(written(node));
    },
    MemberExpression: (node) => {
      if (node.object.type === 'MetaProperty' && !node.computed && HashSet.has(PLAIN_META_PROPERTIES, node.property.name)) {
        plainMetas.push(node.object.start);
      }
    },
    MetaProperty: (node) => {
      if (!Array.contains(plainMetas, node.start)) {
        unread.push(written(node));
      }
    },
    NewExpression: (node) => {
      if (node.callee.type === 'Identifier' && node.callee.name === 'Function') {
        unread.push(written(node));
      }
    },
    TSImportEqualsDeclaration: (node) => {
      unread.push(written(node));
    },
  }).visit(program);

  return {
    loaded,
    unread: [
      ...Array.map(errors, ({ message }) => {
        return message;
      }),
      ...Array.filter(loaded, (specifier) => {
        return HashSet.has(LOADING_MODULES, specifier);
      }),
      ...unread,
    ],
  };
};

/**
 * The specifier of every static import and re-export of a module's text that Node evaluates on type stripping, in the
 * order written: a statement of any clause (names, a default, a namespace, `*`, none), and not one of types alone.
 */
export const loadedSpecifiers = (text: string): readonly string[] => {
  return moduleImports(text).loaded;
};

/**
 * What in a module's text loads a module in a way {@link loadedSpecifiers} does not read, as written: a dynamic
 * `import()`, `import.meta` but for where the module is, a `require` and what makes one, a built-in module read by
 * name, loader hooks, evaluated text, a built-in module that loads code, and the error of a text that does not parse. A
 * caller that follows imports fails on them, since what they load is unknown.
 */
export const unreadImports = (text: string): readonly string[] => {
  return moduleImports(text).unread;
};
