import { Array, HashSet, MutableRef, pipe, Predicate, String } from 'effect';
import { type Node, parseSync, Visitor, type VisitorObject } from 'oxc-parser';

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
 * The names that reach the constructor of functions, which evaluates text, unless they stand at a plain place: the
 * `Function` module of Effect read by a member or named in an import, and the constructor a class declares.
 */
const EVALUATING_NAMES = HashSet.make('constructor', 'Function');

/**
 * The built-in modules that load, evaluate or start code by a name no import states, with the `node:` prefix and
 * without.
 */
const LOADING_MODULES = HashSet.fromIterable(
  Array.flatMap(['child_process', 'cluster', 'inspector', 'module', 'vm', 'worker_threads'], (module) => {
    return [module, `node:${module}`];
  }),
);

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
 * What the walk over a syntax tree found so far, in the order found.
 */
type Found<Entry> = MutableRef.MutableRef<readonly Entry[]>;

/**
 * Adds an entry to what a walk found.
 */
const note = <Entry>(found: Found<Entry>, entry: Entry) => {
  MutableRef.update(found, Array.append(entry));
};

/**
 * Notes the specifier of a statement unless the statement carries types alone, which Node erases with its specifier.
 */
const noteLoaded = (loaded: Found<string>, kind: string | undefined, specifier: string) => {
  if (kind !== 'type') {
    note(loaded, specifier);
  }
};

/**
 * Notes the specifier of every import and re-export statement Node evaluates.
 */
const statementVisitor = (loaded: Found<string>): VisitorObject => {
  return {
    ExportAllDeclaration: (node) => {
      noteLoaded(loaded, node.exportKind, node.source.value);
    },
    ExportNamedDeclaration: (node) => {
      if (Predicate.isNotNull(node.source)) {
        noteLoaded(loaded, node.exportKind, node.source.value);
      }
    },
    ImportDeclaration: (node) => {
      noteLoaded(loaded, node.importKind, node.source.value);
    },
  };
};

/**
 * Notes where a name that could load or evaluate stands at a plain place, by the place's start: the `import.meta` of
 * `import.meta.dirname`, the `Function` of `Function.constant` and of an import's names, and the `constructor` a class
 * declares. A walk enters a node before the names in it, so a plain place is known when the walk reaches its name.
 */
const plainPlaceVisitor = (plain: Found<number>): VisitorObject => {
  return {
    ImportSpecifier: (node) => {
      note(plain, node.imported.start);
      note(plain, node.local.start);
    },
    MemberExpression: (node) => {
      if (node.computed) {
        return;
      }

      if (node.object.type === 'MetaProperty' && HashSet.has(PLAIN_META_PROPERTIES, node.property.name)) {
        note(plain, node.object.start);
      }

      if (node.object.type === 'Identifier' && node.object.name === 'Function') {
        note(plain, node.object.start);
      }
    },
    MethodDefinition: (node) => {
      if (node.kind === 'constructor') {
        note(plain, node.key.start);
      }
    },
  };
};

/**
 * Notes what loads a module or evaluates text without an import statement, as written: a dynamic import, an
 * `import.meta` and a name that reaches the constructor of functions at no plain place, and a loading name anywhere.
 */
const escapeVisitor = (text: string, plain: Found<number>, unread: Found<string>): VisitorObject => {
  /**
   * Notes a node as the text writes it.
   */
  const noteWritten = (node: Node) => {
    note(unread, pipe(text, String.slice(node.start, node.end)));
  };

  /**
   * Whether a node stands at no plain place.
   */
  const isExposed = (node: Node) => {
    return !Array.contains(MutableRef.get(plain), node.start);
  };

  return {
    Identifier: (node) => {
      if (HashSet.has(LOADING_NAMES, node.name) || (HashSet.has(EVALUATING_NAMES, node.name) && isExposed(node))) {
        note(unread, node.name);
      }
    },
    ImportExpression: noteWritten,
    MetaProperty: (node) => {
      if (isExposed(node)) {
        noteWritten(node);
      }
    },
    TSImportEqualsDeclaration: noteWritten,
  };
};

/**
 * Reads a module's text from its syntax tree, so a comment or a text never hides or invents an import. A statement of
 * types alone (`import type`, `export type … from`) is left out, since Node erases it with its specifier; an import
 * whose names are all types stays, since Node keeps its specifier.
 */
const moduleImports = (text: string): ModuleImports => {
  const { errors, program } = parseSync(PARSED_AS, text);
  const loaded: Found<string> = MutableRef.make([]);
  const unread: Found<string> = MutableRef.make([]);
  const plain: Found<number> = MutableRef.make([]);

  new Visitor({
    ...statementVisitor(loaded),
    ...plainPlaceVisitor(plain),
    ...escapeVisitor(text, plain, unread),
  }).visit(program);

  return {
    loaded: MutableRef.get(loaded),
    unread: [
      ...Array.map(errors, ({ message }) => {
        return message;
      }),
      ...Array.filter(MutableRef.get(loaded), (specifier) => {
        return HashSet.has(LOADING_MODULES, specifier);
      }),
      ...MutableRef.get(unread),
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
 * name, loader hooks, evaluated text (`eval`, `Function` and `constructor` at no plain place), a built-in module that
 * loads or starts code, and the error of a text that does not parse. A
 * caller that follows imports fails on them, since what they load is unknown.
 */
export const unreadImports = (text: string): readonly string[] => {
  return moduleImports(text).unread;
};
