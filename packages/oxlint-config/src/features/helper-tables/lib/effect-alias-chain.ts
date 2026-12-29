import { Array, Function, Match, Number, Option, pipe, Record, Tuple } from 'effect';
import type { Expression, TSTypeQueryExprName, VariableDeclarator } from 'oxc-parser';

import { identifierName } from '../../../shared/lib/identifier-name.ts';
import type { Definition } from '../../../shared/lib/parsed-definitions.ts';
import { definitionsOf, type ImportedName, type Resolve, type Scope, scopeOf } from '../../../shared/lib/parsed-module.ts';

/**
 * A reference to a declaration: a name, or a member of an imported namespace.
 */
interface Reference {
  readonly name: string;
  readonly owner: Option.Option<string>;
}

/**
 * A definition with the scope of the module it is in.
 */
export type Located = readonly [Scope, Definition];

/**
 * The deepest chain of aliases (`export const x = internal.x`) followed before giving up.
 */
export const MAX_ALIAS_DEPTH = 6;

/**
 * The reference an expression makes (`forEach`, `internal.forEach`) or a `typeof`
 * type query makes (`typeof Effect.forEach`), or none for any other node.
 */
const referenceOf = (node: Expression | TSTypeQueryExprName): Option.Option<Reference> => {
  return Match.value(node).pipe(
    Match.withReturnType<Option.Option<Reference>>(),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some({
        name,
        owner: Option.none(),
      });
    }),
    Match.discriminator('type')('MemberExpression', ({ object, property }) => {
      return Option.all({
        name: identifierName(property),
        owner: Option.map(identifierName(object), Option.some),
      });
    }),
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return Option.map(identifierName(left), (owner) => {
        return {
          name: right.name,
          owner: Option.some(owner),
        };
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The scope and local name that an export of a module imported by a scope leads to.
 */
const reach = (scope: Scope, resolve: Resolve, { imported, specifier }: ImportedName): Option.Option<readonly [Scope, string]> => {
  return pipe(
    resolve(specifier, scope.file.path),
    Option.map(scopeOf),
    Option.flatMap((target) => {
      return Option.map(Record.get(target.exports, imported), (local) => {
        return Tuple.make(target, local);
      });
    }),
  );
};

/**
 * The scope and local name a reference points at: a name of the module itself, or an export of the module it imports.
 */
const aliasTarget = (scope: Scope, resolve: Resolve, reference: Reference): Option.Option<readonly [Scope, string]> => {
  return Option.match(reference.owner, {
    onNone: () => {
      return Option.match(Record.get(scope.imports, reference.name), {
        onNone: () => {
          return Option.some(Tuple.make(scope, reference.name));
        },
        onSome: (imported) => {
          return reach(scope, resolve, imported);
        },
      });
    },
    onSome: (owner) => {
      return pipe(
        Record.get(scope.imports, owner),
        Option.filter(({ imported }) => {
          return imported === '*';
        }),
        Option.flatMap(({ specifier }) => {
          return reach(scope, resolve, {
            imported: reference.name,
            specifier,
          });
        }),
      );
    },
  });
};

/**
 * The reference a declarator aliases: the `typeof` its type
 * annotation names, or its initializer when that is a reference.
 */
const aliasReference = (declarator: VariableDeclarator): Option.Option<Reference> => {
  const initializer = Option.flatMap(Option.fromNullishOr(declarator.init), referenceOf);

  return Option.match(Option.fromNullishOr(declarator.id.typeAnnotation?.typeAnnotation), {
    onNone: Function.constant(initializer),
    onSome: (type) => {
      return Match.value(type).pipe(
        Match.discriminator('type')('TSTypeQuery', ({ exprName }) => {
          return referenceOf(exprName);
        }),
        Match.orElse(Function.constant(initializer)),
      );
    },
  });
};

/**
 * The references a definition leads to: what its declarator aliases.
 */
const referencesOf = (definition: Definition): readonly Reference[] => {
  return Match.value(definition).pipe(
    Match.discriminator('type')('VariableDeclarator', (declarator) => {
      return Option.toArray(aliasReference(declarator));
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The references a name leads to: those of its own definitions, or, when it declares none, the import it re-exports.
 */
const referencesOfName = (scope: Scope, name: string, own: readonly Located[]): readonly Reference[] => {
  return Array.match(own, {
    onEmpty: () => {
      return Option.toArray(
        Option.liftPredicate(
          {
            name,
            owner: Option.none<string>(),
          },
          () => {
            return Record.has(scope.imports, name);
          },
        ),
      );
    },
    onNonEmpty: (definitions) => {
      return Array.flatMap(definitions, ([, definition]) => {
        return referencesOf(definition);
      });
    },
  });
};

/**
 * The walk of the definitions a name leads to, `depth` aliases deep.
 */
const walk = (resolve: Resolve, depth: number) => {
  /**
   * The definitions a reference of the scope leads to.
   */
  const follow = (scope: Scope, reference: Reference): readonly Located[] => {
    return Option.match(aliasTarget(scope, resolve, reference), {
      onNone: Function.constant([]),
      onSome: ([target, local]) => {
        return walk(resolve, depth + 1)(target, local);
      },
    });
  };

  return (scope: Scope, name: string): readonly Located[] => {
    const own = Array.map(definitionsOf(scope, name), (definition) => {
      return Tuple.make(scope, definition);
    });

    return Match.value(depth).pipe(
      Match.when(Number.isLessThan(MAX_ALIAS_DEPTH), () => {
        return [
          ...own,
          ...Array.flatMap(referencesOfName(scope, name, own), (reference) => {
            return follow(scope, reference);
          }),
        ];
      }),
      Match.orElse(Function.constant(own)),
    );
  };
};

/**
 * The definitions a name leads to in order, the first ones its own and the next ones what it aliases or re-exports.
 */
export const chainOf = (scope: Scope, name: string, resolve: Resolve): readonly Located[] => {
  return walk(resolve, 0)(scope, name);
};

/**
 * The definitions the callee of a call leads to (`makeRunMain`, `Runtime.makeRunMain`), as the chain of a name does.
 */
export const chainOfCallee = (scope: Scope, callee: Expression, resolve: Resolve): readonly Located[] => {
  return Option.match(referenceOf(callee), {
    onNone: Function.constant([]),
    onSome: (reference) => {
      return Option.match(aliasTarget(scope, resolve, reference), {
        onNone: Function.constant([]),
        onSome: ([target, local]) => {
          return walk(resolve, 1)(target, local);
        },
      });
    },
  });
};
