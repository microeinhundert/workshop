import { Array, HashSet, Match, MutableHashMap, Number, Option, Order, pipe, Predicate, String } from 'effect';
import type { Definition, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { EFFECT_CONSTRUCTORS } from '../model/effect-constructors.ts';
import { declarationPaths } from './module-imports.ts';
import { type IdentifierNode, isNodeOfType } from './node-types.ts';
import { resolveVariable } from './scope.ts';
import { isSyntaxWrapper, unwrapSyntax } from './typed-wrappers.ts';

/**
 * What counts when a reference is resolved: the packages whose imports
 * count, whether globals count and whether type-only imports count.
 */
interface ReferenceScope {
  /**
   * Whether a name no binding of the file declares counts as the global of that name.
   */
  readonly globals: boolean;
  /**
   * The packages whose imports count (`effect`, or `@effect/vitest`, `vitest` and
   * `vite-plus/test` together). A package may be a subpath, so that its modules read
   * without it: with `effect/process`, `import { ChildProcess } from 'effect/process'`
   * reads as `ChildProcess`, where with `effect` alone it reads as `process.ChildProcess`.
   */
  readonly packages: readonly string[];
  /**
   * Whether imports that bring only types (`import type`) count too.
   */
  readonly types: boolean;
}

/**
 * The path each node stands for, none included, as far as a rule has asked for it.
 */
type PathsByNode = WeakMap<ESTree.Node, Option.Option<readonly string[]>>;

/**
 * What a rule resolves references against: the scopes of the file it lints and what counts. Built once per
 * file with `packageReferences`, `globalReferences`, `packageAndGlobalReferences` or `typeReferences`.
 */
export interface References extends ReferenceScope {
  /**
   * The paths already resolved with the same packages, globals and types, by any rule.
   */
  readonly paths: PathsByNode;
  /**
   * The source of the file the rule lints, whose scopes resolve the references.
   */
  readonly sourceCode: SourceCode;
}

/**
 * The resolved paths by what counts for them. Most rules ask for the path of every call, and nearly all count the same
 * few packages, so each path is resolved once for all of them: resolving it per rule takes two thirds of a lint. A node
 * belongs to one file and is released with it, so no path outlives its file.
 */
const PATHS_BY_SCOPE = MutableHashMap.empty<string, PathsByNode>();

/**
 * The resolved paths that all references with the same packages, globals and types share.
 */
const sharedPaths = ({ globals, packages, types }: ReferenceScope): PathsByNode => {
  const key = Array.join([`${globals}`, `${types}`, ...packages], ' ');

  return Option.getOrElse(MutableHashMap.get(PATHS_BY_SCOPE, key), () => {
    const paths: PathsByNode = new WeakMap();

    MutableHashMap.set(PATHS_BY_SCOPE, key, paths);

    return paths;
  });
};

/**
 * The references of a file with what counts for them.
 */
const referencesOf = (sourceCode: SourceCode, scope: ReferenceScope): References => {
  return {
    ...scope,
    paths: sharedPaths(scope),
    sourceCode,
  };
};

/**
 * Orders paths from the shortest: of the packages an import matches, the
 * most specific one (`effect/process` over `effect`) gives the path.
 */
const SHORTEST_FIRST = Order.mapInput(Number.Order, (path: readonly string[]) => {
  return Array.length(path);
});

/**
 * The references of a file that resolve against the given packages: an import of
 * one of them, under any local name; a name no binding declares resolves to none.
 */
export const packageReferences = (sourceCode: SourceCode, ...packages: readonly string[]): References => {
  return referencesOf(sourceCode, {
    globals: false,
    packages,
    types: false,
  });
};

/**
 * The references of a file that resolve against no package: only the undeclared
 * globals (`Reflect`, `URL`, `document`), read directly or from a global owner.
 */
export const globalReferences = (sourceCode: SourceCode): References => {
  return referencesOf(sourceCode, {
    globals: true,
    packages: [],
    types: false,
  });
};

/**
 * The references of a file that resolve against the given packages and the globals together: an import of one of the
 * packages, and an undeclared name as the global of that name, so that `Effect.runPromise` reads the same whether
 * `Effect` is imported or, as in a snippet or under Vitest's globals, used without a declaration.
 */
export const packageAndGlobalReferences = (sourceCode: SourceCode, ...packages: readonly string[]): References => {
  return referencesOf(sourceCode, {
    globals: true,
    packages,
    types: false,
  });
};

/**
 * The same references, with type-only imports counting too, for resolving the names of types (`import type { Record }
 * from 'effect'` then `Record.ReadonlyRecord`, which `resolvePath` reads as a member of `Record`).
 */
export const typeReferences = ({ globals, packages, sourceCode }: References): References => {
  return referencesOf(sourceCode, {
    globals,
    packages,
    types: true,
  });
};

/**
 * Whether a node is an import specifier marked `type` (`import { type Record } from 'effect'`).
 */
const isTypeSpecifier = (node: ESTree.Node): node is ESTree.ImportSpecifier => {
  return node.type === 'ImportSpecifier' && node.importKind === 'type';
};

/**
 * Whether an import brings in only types: an `import type` declaration or a `type` specifier.
 */
const isTypeOnlyImport = (declaration: ESTree.ImportDeclaration, specifier: ESTree.Node): boolean => {
  return declaration.importKind === 'type' || isTypeSpecifier(specifier);
};

/**
 * The path below a package that an import binding stands for, when it imports from one of the packages as a value.
 */
const importBindingPath = (references: References, definition: Definition): Option.Option<readonly string[]> => {
  return pipe(
    Option.fromNullishOr(definition.parent),
    Option.filter(isNodeOfType('ImportDeclaration')),
    Option.filter((declaration) => {
      return references.types || !isTypeOnlyImport(declaration, definition.node);
    }),
    Option.flatMap((declaration) => {
      const paths = Array.flatMap(references.packages, (packageName) => {
        return pipe(
          declarationPaths(declaration, packageName),
          Array.findFirst(([local]) => {
            return local === definition.name.name;
          }),
          Option.map(([, path]) => {
            return path;
          }),
          Option.toArray,
        );
      });

      return Array.head(Array.sort(paths, SHORTEST_FIRST));
    }),
  );
};

/**
 * The path of a global by its name, for references that count globals.
 */
const globalPath = (references: References, name: string): Option.Option<readonly string[]> => {
  return Option.liftPredicate(Array.of(name), () => {
    return references.globals;
  });
};

/**
 * The global constructor an import from Effect binds by its own name
 * (`import { String } from 'effect/String'`), none for any other import.
 */
const importedConstructor = ({ sourceCode }: References, definition: Definition): Option.Option<string> => {
  return pipe(
    importBindingPath(packageReferences(sourceCode, 'effect'), definition),
    Option.filter(Predicate.isTupleOf(2)),
    Option.filter(([module, member]) => {
      return module === member && HashSet.has(EFFECT_CONSTRUCTORS, member);
    }),
    Option.map(([module]) => {
      return module;
    }),
  );
};

/**
 * The path an identifier stands for: the import of one of the packages that declares
 * it, or, when no binding of the file declares it and the references count globals,
 * the global it names. An import of a global constructor from Effect is that global.
 */
const identifierPath = (references: References, identifier: IdentifierNode): Option.Option<readonly string[]> => {
  const declaration = Option.flatMap(resolveVariable(references.sourceCode, identifier), (variable) => {
    return Array.head(variable.defs);
  });

  return Option.match(declaration, {
    onNone: () => {
      return globalPath(references, identifier.name);
    },
    onSome: (definition) => {
      return Option.match(importedConstructor(references, definition), {
        onNone: () => {
          return importBindingPath(references, definition);
        },
        onSome: (name) => {
          return globalPath(references, name);
        },
      });
    },
  });
};

/**
 * The global objects whose members are the globals themselves: `globalThis.URL`, `window.URL` and `self.URL` are `URL`.
 */
const GLOBAL_OWNERS = HashSet.make('globalThis', 'self', 'window');

/**
 * The path a member is read from, given the path its owner resolves to:
 * the root of the globals for a global owner, the owner's path otherwise.
 */
const memberOwner = (path: readonly string[]): readonly string[] => {
  if (Predicate.isTupleOf(path, 1) && HashSet.has(GLOBAL_OWNERS, path[0])) {
    return [];
  }

  return path;
};

/**
 * The path a member stands for: the path its owner resolves to followed by its name, for a member written with a dot.
 */
const memberPath = (owner: Option.Option<readonly string[]>, name: Option.Option<string>): Option.Option<readonly string[]> => {
  return Option.flatMap(Option.map(owner, memberOwner), (ownerPath) => {
    return Option.map(name, (segment) => {
      return Array.append(ownerPath, segment);
    });
  });
};

/**
 * The name of a member written with a dot (`Effect.promise`, `Effect?.promise`); none for a computed member.
 */
const dotName = (member: ESTree.MemberExpression): Option.Option<string> => {
  if (member.computed || member.property.type !== 'Identifier') {
    return Option.none();
  }

  return Option.some(member.property.name);
};

/**
 * The name of a member that may be a global constructor its module of
 * Effect exports: one of the constructors' names, written with a dot.
 */
const constructorName = (member: ESTree.MemberExpression): Option.Option<string> => {
  return Option.filter(dotName(member), (name) => {
    return HashSet.has(EFFECT_CONSTRUCTORS, name);
  });
};

/**
 * Resolves the path a node stands for.
 */
type PathResolver = (references: References, node: ESTree.Node) => Option.Option<readonly string[]>;

/**
 * The segments of the path a node stands for. A global constructor read from the module of
 * Effect that shadows it stands for the global, whatever packages the references count, so
 * a rule about the global sees both spellings and one about the module sees neither.
 * `resolve` resolves the owner of a member and what a wrapper holds.
 */
const nodePath = (references: References, node: ESTree.Node, resolve: PathResolver): Option.Option<readonly string[]> => {
  return Match.value(node).pipe(
    Match.withReturnType<Option.Option<readonly string[]>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return identifierPath(references, identifier);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      const constructor = Option.filter(constructorName(member), (name) => {
        return Option.contains(Option.map(resolve(packageReferences(references.sourceCode, 'effect'), member.object), Array.join('.')), name);
      });

      return Option.match(constructor, {
        onNone: () => {
          return memberPath(resolve(references, member.object), dotName(member));
        },
        onSome: (name) => {
          return globalPath(references, name);
        },
      });
    }),
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return memberPath(resolve(references, left), Option.some(right.name));
    }),
    Match.when(isSyntaxWrapper, (wrapper) => {
      return resolve(references, unwrapSyntax(wrapper));
    }),
    Match.orElse(Option.none<readonly string[]>),
  );
};

/**
 * The segments of the path a node stands for, resolved once for all references that count the same ({@link nodePath}).
 */
const resolvePath: PathResolver = (references, node) => {
  const known = references.paths.get(node);

  if (Predicate.isNotUndefined(known)) {
    return known;
  }

  const path = nodePath(references, node, resolvePath);

  references.paths.set(node, path);

  return path;
};

/**
 * The path below a package that a reference reads, joined with dots:
 *
 * - an import of one of the packages under any local name: `import { Effect as Fx } from 'effect'` then `Fx.promise` →
 *   `Effect.promise`, `import * as Fx from 'effect/Effect'` then `Fx.promise` → `Effect.promise`,
 *   `import * as effect from 'effect'` then `effect.Effect.promise` → `Effect.promise`;
 * - a member written with a dot: `Effect.promise`, `Effect?.promise`, and the qualified name of a type,
 *   `Record.ReadonlyRecord` (type-only imports count when the references are `typeReferences`);
 * - through parentheses and the TypeScript wrappers `as`, `satisfies`, `!` and `<T>x`;
 * - when the references count globals, an undeclared global by its own name, read directly or from
 *   a global owner (`Reflect.get`, `globalThis.Reflect.get`, `window.URL` → `Reflect.get`, `URL`);
 *   the undeclared `Effect` and `vi` of a snippet or of Vitest's globals read the same way;
 * - also when the references count globals, a global constructor as the module of Effect
 *   that shadows it exports it (`String.String.raw`, `new RegExp.RegExp(…)` → `String.raw`,
 *   `RegExp`), and none when they do not, since it is no function of that module.
 *
 * None for any other spelling, on purpose
 * (packages/oxlint-config/docs/accepted-gaps.md#what-the-rules-leave-out-on-purpose): a `const` alias or destructuring,
 * a computed member (`Effect['promise']`), a local binding of any other kind, an import of another package and a call.
 */
export const referencePath = (references: References, node: ESTree.Node): Option.Option<string> => {
  return Option.map(resolvePath(references, node), Array.join('.'));
};

/**
 * Whether a reference reads one of the given paths (`['Effect.promise', 'Effect.runSync']`, or one path as
 * `['describe']`), as `referencePath` resolves it. Rules test a reference through this, or `isReferenceStartingWith`,
 * never by matching on `referencePath` to test membership (using the path as a lookup key or in a message is fine).
 */
export const isReferenceTo = (references: References, node: ESTree.Node, paths: readonly string[]): boolean => {
  return Option.exists(referencePath(references, node), (path) => {
    return Array.contains(paths, path);
  });
};

/**
 * Whether a reference reads a path that starts with the given
 * prefix (`Effect.fork`, `Layer.`), as `referencePath` resolves it.
 */
export const isReferenceStartingWith = (references: References, node: ESTree.Node, prefix: string): boolean => {
  return Option.exists(referencePath(references, node), String.startsWith(prefix));
};

/**
 * Whether a node reads a value rather than declares a name: a member, or an
 * identifier that is called or given to a call (`ignore`, `effect.pipe(ignore)`).
 */
export const isRead = (node: ESTree.Node): boolean => {
  return node.type === 'MemberExpression' || node.parent?.type === 'CallExpression';
};
