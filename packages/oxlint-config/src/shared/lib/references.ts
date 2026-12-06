import { Array, HashSet, Match, Number, Option, Order, pipe, Predicate, String } from 'effect';
import type { Definition, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { declarationPaths } from './module-imports.ts';
import { type IdentifierNode, isNodeOfType } from './node-types.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';
import { isSyntaxWrapper, unwrapSyntax } from './typed-wrappers.ts';

/**
 * What a rule resolves references against: the scopes of the file it lints, the packages whose imports count, whether
 * globals count and whether type-only imports count. Built once per file with `packageReferences`, `globalReferences`,
 * `packageAndGlobalReferences` or `typeReferences`.
 */
export interface References {
  /**
   * Whether a name no binding of the file declares counts as the global of that name.
   */
  readonly globals: boolean;
  /**
   * The packages whose imports count (`effect`, or `@effect/vitest`, `vitest` and `vite-plus/test` together). A package
   * may be a subpath, so that its modules read without it: with `effect/process`,
   * `import { ChildProcess } from 'effect/process'` reads as `ChildProcess`, where with `effect` alone it reads as
   * `process.ChildProcess`.
   */
  readonly packages: readonly string[];
  /**
   * The source of the file the rule lints, whose scopes resolve the references.
   */
  readonly sourceCode: SourceCode;
  /**
   * Whether imports that bring only types (`import type`) count too.
   */
  readonly types: boolean;
}

/**
 * The global objects whose members are the globals themselves: `globalThis.URL`, `window.URL` and `self.URL` are `URL`.
 */
const GLOBAL_OWNERS = HashSet.make('globalThis', 'self', 'window');

/**
 * Orders paths from the shortest: of the packages an import matches, the most specific one (`effect/process` over
 * `effect`) gives the path.
 */
const SHORTEST_FIRST = Order.mapInput(Number.Order, (path: readonly string[]) => {
  return Array.length(path);
});

/**
 * The deepest chain of `const` aliases and destructurings followed before giving up, which also ends a cycle.
 */
const MAX_DEPTH = 8;

/**
 * The references of a file that resolve against the given packages: an import of one of them, under any local name, and
 * what a `const` aliases or destructures from one; a name no binding declares resolves to none.
 */
export const packageReferences = (sourceCode: SourceCode, ...packages: readonly string[]): References => {
  return {
    globals: false,
    packages,
    sourceCode,
    types: false,
  };
};

/**
 * The references of a file that resolve against no package: only the undeclared globals (`Reflect`, `URL`, `document`),
 * read directly or from a global owner, and what a `const` aliases or destructures from them.
 */
export const globalReferences = (sourceCode: SourceCode): References => {
  return {
    globals: true,
    packages: [],
    sourceCode,
    types: false,
  };
};

/**
 * The references of a file that resolve against the given packages and the globals together: an import of one of the
 * packages, and an undeclared name as the global of that name, so that `Effect.runPromise` reads the same whether
 * `Effect` is imported or, as in a snippet or under Vitest's globals, used without a declaration.
 */
export const packageAndGlobalReferences = (sourceCode: SourceCode, ...packages: readonly string[]): References => {
  return {
    globals: true,
    packages,
    sourceCode,
    types: false,
  };
};

/**
 * The same references, with type-only imports counting too, for resolving the names of types (`import type { Record }
 * from 'effect'` then `Record.ReadonlyRecord`, which `resolvePath` reads as a member of `Record`).
 */
export const typeReferences = (references: References): References => {
  return {
    ...references,
    types: true,
  };
};

/**
 * Resolves a node to the segments of the path it stands for, as `resolvePath` does at a given depth.
 */
type Resolve = (node: ESTree.Node) => Option.Option<readonly string[]>;

/**
 * What a `const` binding aliases: the initializer it reads from, and the keys of the destructuring that lead from it to
 * the binding (`const Fx = Effect` → `Effect` and no keys, `const { promise } = Effect` → `Effect` and `promise`).
 */
interface Alias {
  readonly initializer: ESTree.Expression;
  readonly keys: readonly string[];
}

/**
 * Whether a node is an import specifier marked `type` (`import { type Record } from 'effect'`).
 */
const isTypeSpecifier = (node: ESTree.Node): boolean => {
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
 * The keys below a key: the key followed by them.
 */
const prependKey = (key: string, keys: readonly string[]): readonly string[] => {
  return Array.prepend(keys, key);
};

/**
 * The keys that lead from the top of a destructuring pattern to the binding it declares, as
 * `const { Effect: { promise: run } } = effect` leads to `run` through `Effect` and `promise`; none when the binding sits
 * behind a computed key, a rest element or an array pattern.
 */
const patternKeys = (pattern: ESTree.Node, binding: ESTree.Node): Option.Option<readonly string[]> => {
  return Match.value(pattern).pipe(
    Match.withReturnType<Option.Option<readonly string[]>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.liftPredicate([], () => {
        return identifier === binding;
      });
    }),
    Match.discriminator('type')('AssignmentPattern', (assignment) => {
      return patternKeys(assignment.left, binding);
    }),
    Match.discriminator('type')('ObjectPattern', (object) => {
      return Array.findFirst(object.properties, (property: ESTree.Node) => {
        return Option.flatMap(Option.liftPredicate(property, isNodeOfType('Property')), (keyed) => {
          return Option.zipWith(staticKeyName(keyed), patternKeys(keyed.value, binding), prependKey);
        });
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * What a `const` binding aliases; none for a binding of any other kind and for a `const` without an initializer.
 */
const constAlias = (definition: Definition): Option.Option<Alias> => {
  const { node, parent } = definition;

  if (node.type !== 'VariableDeclarator' || parent?.type !== 'VariableDeclaration' || parent.kind !== 'const') {
    return Option.none();
  }

  return Option.flatMap(Option.fromNullishOr(node.init), (initializer) => {
    return Option.map(patternKeys(node.id, definition.name), (keys) => {
      return {
        initializer,
        keys,
      };
    });
  });
};

/**
 * Whether a path is a global owner, whose members are the globals themselves.
 */
const isGlobalOwner = (path: readonly string[]): boolean => {
  return Predicate.isTupleOf(path, 1) && HashSet.has(GLOBAL_OWNERS, path[0]);
};

/**
 * The path a member is read from, given the path its owner resolves to: the root of the globals for a global owner,
 * the owner's path otherwise.
 */
const memberOwner = (path: readonly string[]): readonly string[] => {
  if (isGlobalOwner(path)) {
    return [];
  }

  return path;
};

/**
 * The path a `const` alias stands for: what its initializer resolves to, followed by the keys of the destructuring
 * (`const Fx = Effect` → `Effect`, `const { promise } = Effect` → `Effect.promise`).
 */
const aliasPath = (resolve: Resolve, { initializer, keys }: Alias): Option.Option<readonly string[]> => {
  const target = Array.isReadonlyArrayEmpty(keys) ? resolve(initializer) : Option.map(resolve(initializer), memberOwner);

  return Option.map(target, Array.appendAll(keys));
};

/**
 * The path an identifier stands for: what its declaration resolves to (an import of one of the packages, or a `const`
 * that aliases or destructures a resolved reference), or, when no binding of the file declares it and the references
 * count globals, the global it names. `resolve` resolves an alias's initializer.
 */
const identifierPath = (references: References, identifier: IdentifierNode, resolve: Resolve): Option.Option<readonly string[]> => {
  const declaration = Option.flatMap(resolveVariable(references.sourceCode, identifier), (variable) => {
    return Array.head(variable.defs);
  });

  return Option.match(declaration, {
    onNone: () => {
      return Option.liftPredicate(Array.of(identifier.name), () => {
        return references.globals;
      });
    },
    onSome: (definition) => {
      return Option.orElse(importBindingPath(references, definition), () => {
        return Option.flatMap(constAlias(definition), (alias) => {
          return aliasPath(resolve, alias);
        });
      });
    },
  });
};

/**
 * The path a statically named member stands for: the path of its owner, as `resolve` resolves it, followed by its name.
 */
const memberPath = (resolve: Resolve, owner: ESTree.Node, name: Option.Option<string>): Option.Option<readonly string[]> => {
  return Option.flatMap(Option.map(resolve(owner), memberOwner), (ownerPath) => {
    return Option.map(name, (segment) => {
      return Array.append(ownerPath, segment);
    });
  });
};

/**
 * The segments of the path a node stands for, `depth` aliases deep.
 */
const resolvePath = (references: References, node: ESTree.Node, depth: number): Option.Option<readonly string[]> => {
  if (Number.isGreaterThanOrEqualTo(depth, MAX_DEPTH)) {
    return Option.none();
  }

  /**
   * Resolves the owner of a member or qualified name at the same depth.
   */
  const resolveOwner: Resolve = (owner) => {
    return resolvePath(references, owner, depth);
  };

  return Match.value(node).pipe(
    Match.withReturnType<Option.Option<readonly string[]>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return identifierPath(references, identifier, (initializer) => {
        return resolvePath(references, initializer, depth + 1);
      });
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return memberPath(resolveOwner, member.object, memberName(member));
    }),
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return memberPath(resolveOwner, left, Option.some(right.name));
    }),
    Match.when(isSyntaxWrapper, (wrapper) => {
      return resolvePath(references, unwrapSyntax(wrapper), depth);
    }),
    Match.orElse(Option.none<readonly string[]>),
  );
};

/**
 * The path below a package that a reference reads, joined with dots, whatever spelling reaches it:
 *
 * - an import of one of the packages under any local name: `import { Effect as Fx } from 'effect'` then `Fx.promise` →
 *   `Effect.promise`, `import * as Fx from 'effect/Effect'` then `Fx.promise` → `Effect.promise`,
 *   `import * as effect from 'effect'` then `effect.Effect.promise` → `Effect.promise`;
 * - a `const` that aliases or destructures a resolved reference: `const { promise } = Effect` then `promise` →
 *   `Effect.promise`;
 * - a member written statically: `Effect.promise`, `Effect['promise']`, ``Effect[`promise`]``, `Effect?.promise`, and
 *   the qualified name of a type, `Record.ReadonlyRecord`, which reads as a member (type-only imports count when the
 *   references are `typeReferences`);
 * - through parentheses and the TypeScript wrappers `as`, `satisfies`, `!` and `<T>x`;
 * - when the references count globals, an undeclared global by its own name, read directly or from a global owner:
 *   `Reflect.get`, `globalThis.Reflect.get`, `window.URL` and `self.location` → `Reflect.get`, `URL`, `location`; the
 *   undeclared `Effect` and `vi` of a snippet or of Vitest's globals read the same way.
 *
 * None for a local binding of any other kind (a parameter, a `let`, a `const` of a value that is no reference), an
 * import of another package, an undeclared name when the references count no globals, a computed member and a call.
 */
export const referencePath = (references: References, node: ESTree.Node): Option.Option<string> => {
  return Option.map(resolvePath(references, node, 0), Array.join('.'));
};

/**
 * Whether a reference reads one of the given paths (`['Effect.promise', 'Effect.runSync']`, or one path as
 * `['describe']`), as `referencePath` resolves it. Rules test a reference through this, `isReferenceStartingWith` or
 * `isDestructuredReferenceTo`, never by matching on `referencePath` to test membership (using the path as a lookup key
 * or in a message is fine).
 */
export const isReferenceTo = (references: References, node: ESTree.Node, paths: readonly string[]): boolean => {
  return Option.exists(referencePath(references, node), (path) => {
    return Array.contains(paths, path);
  });
};

/**
 * Whether a reference reads a path that starts with the given prefix (`Effect.fork`, `Layer.`), as `referencePath`
 * resolves it.
 */
export const isReferenceStartingWith = (references: References, node: ESTree.Node, prefix: string): boolean => {
  return Option.exists(referencePath(references, node), String.startsWith(prefix));
};

/**
 * The path a property of a destructuring pattern binds, as `referencePath` resolves its binding (`promise` of
 * `const { promise } = Effect` → `Effect.promise`); none for any other node and for a property whose value is a nested
 * pattern, whose own properties bind.
 */
export const destructuredPath = (references: References, node: ESTree.Node): Option.Option<string> => {
  if (node.type !== 'Property' || node.parent.type !== 'ObjectPattern') {
    return Option.none();
  }

  const binding = Match.value(node.value).pipe(
    Match.withReturnType<ESTree.Node>(),
    Match.discriminator('type')('AssignmentPattern', (assignment) => {
      return assignment.left;
    }),
    Match.orElse((value) => {
      return value;
    }),
  );

  return Option.flatMap(Option.liftPredicate(binding, isNodeOfType('Identifier')), (identifier) => {
    return referencePath(references, identifier);
  });
};

/**
 * Whether a property of a destructuring pattern binds one of the given paths (`['Effect.runPromise']`), as
 * `destructuredPath` resolves it.
 */
export const isDestructuredReferenceTo = (references: References, node: ESTree.Node, paths: readonly string[]): boolean => {
  return Option.exists(destructuredPath(references, node), (path) => {
    return Array.contains(paths, path);
  });
};
