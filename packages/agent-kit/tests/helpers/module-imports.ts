import { Array, HashSet, MutableRef, pipe, Predicate, String } from 'effect';
import { type CallExpression, type NewExpression, type Node, parseSync, Visitor, type VisitorObject } from 'oxc-parser';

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
 * Whether a call or a construction is of `Function`, which evaluates text.
 */
const evaluatesText = ({ callee }: CallExpression | NewExpression) => {
  return callee.type === 'Identifier' && callee.name === 'Function';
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
 * Notes every `import.meta` that is not read for where the module is. A walk enters `import.meta.dirname` before the
 * `import.meta` in it, so the plain reads are known by their place when the walk reaches them.
 */
const metaVisitor = (text: string, unread: Found<string>): VisitorObject => {
  const plain: Found<number> = MutableRef.make([]);

  return {
    MemberExpression: (node) => {
      if (node.object.type === 'MetaProperty' && !node.computed && HashSet.has(PLAIN_META_PROPERTIES, node.property.name)) {
        note(plain, node.object.start);
      }
    },
    MetaProperty: (node) => {
      if (!Array.contains(MutableRef.get(plain), node.start)) {
        note(unread, pipe(text, String.slice(node.start, node.end)));
      }
    },
  };
};

/**
 * Notes what loads a module without an import statement, as written.
 */
const escapeVisitor = (text: string, unread: Found<string>): VisitorObject => {
  /**
   * Notes a node as the text writes it.
   */
  const noteWritten = (node: Node) => {
    note(unread, pipe(text, String.slice(node.start, node.end)));
  };

  return {
    CallExpression: (node) => {
      if (evaluatesText(node)) {
        noteWritten(node);
      }
    },
    Identifier: (node) => {
      if (HashSet.has(LOADING_NAMES, node.name)) {
        note(unread, node.name);
      }
    },
    ImportExpression: noteWritten,
    NewExpression: (node) => {
      if (evaluatesText(node)) {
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

  new Visitor({
    ...statementVisitor(loaded),
    ...metaVisitor(text, unread),
    ...escapeVisitor(text, unread),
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
 * name, loader hooks, evaluated text, a built-in module that loads code, and the error of a text that does not parse. A
 * caller that follows imports fails on them, since what they load is unknown.
 */
export const unreadImports = (text: string): readonly string[] => {
  return moduleImports(text).unread;
};
