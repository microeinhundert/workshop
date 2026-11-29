import { Function, HashMap, HashSet, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree, type Fixer } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from '../../shared/lib/identifier-named.ts';
import { createTypeAliasEnvironment, hasVisibleTypeBinding } from '../../shared/lib/type-alias-resolution.ts';

/**
 * Array and tuple type nodes, which describe mutable sequences unless prefixed with `readonly`.
 */
type SequenceType = ESTree.TSArrayType | ESTree.TSTupleType;

/**
 * Members of an object type that can carry the `readonly` modifier.
 */
type ObjectTypeMember = ESTree.TSIndexSignature | ESTree.TSPropertySignature;

/**
 * Type positions whose operand binds tighter than a `readonly` prefix.
 * A sequence type fixed in one of them is parenthesized: `(readonly T[])[]`, `(readonly T[])[number]`.
 */
const TIGHT_PARENTS = HashSet.make('TSArrayType', 'TSIndexedAccessType');

/**
 * Bodies that declare the members of an object type: interfaces and object type literals.
 * Index signatures in class bodies are left to the class rules.
 */
const OBJECT_TYPE_BODIES = HashSet.make('TSInterfaceBody', 'TSTypeLiteral');

/**
 * Global collection types with in-place writes, by the read-only type that replaces them.
 */
const READONLY_COLLECTIONS = HashMap.make(['Array', 'ReadonlyArray'], ['Map', 'ReadonlyMap'], ['Set', 'ReadonlySet']);

/**
 * The global object, through which a type can name a global collection (`globalThis.Array<T>`).
 */
const GLOBAL_THIS = 'globalThis';

/**
 * Whether a node lies inside an ambient module (`declare module '…'`, `declare global`, `declare namespace`).
 * Such declarations describe or augment types owned by another package and must keep that package's shape.
 */
const isAmbient = (node: ESTree.Node): boolean => {
  if (node.type === 'TSModuleDeclaration' && node.declare) {
    return true;
  }

  return Match.value(node).pipe(
    Match.discriminator('type')('Program', Function.constFalse),
    Match.orElse((child) => {
      return isAmbient(child.parent);
    }),
  );
};

/**
 * Whether a sequence type is already the operand of a `readonly` type operator.
 */
const isReadonlyOperand = (node: SequenceType): boolean => {
  const { parent } = node;

  return parent.type === 'TSTypeOperator' && parent.operator === 'readonly';
};

/**
 * Prefixes a sequence type with `readonly`, parenthesized where the prefix would otherwise bind to an outer type.
 */
const prefixReadonly = (context: Context, node: SequenceType) => {
  return (fixer: Fixer) => {
    if (HashSet.has(TIGHT_PARENTS, node.parent.type)) {
      return fixer.replaceText(node, `(readonly ${context.sourceCode.getText(node)})`);
    }

    return fixer.insertTextBefore(node, 'readonly ');
  };
};

/**
 * Reports an array or tuple type that is not the operand of `readonly`.
 */
const checkSequence = (context: Context, node: SequenceType) => {
  if (isReadonlyOperand(node) || isAmbient(node)) {
    return;
  }

  context.report({
    fix: prefixReadonly(context, node),
    messageId: 'readonlySequence',
    node,
  });
};

/**
 * The global type a type name refers to: a plain name no local declaration shadows (`Array`), or a member of
 * `globalThis` (`globalThis.Array`).
 */
const globalTypeName = (context: Context, typeName: ESTree.Node): Option.Option<string> => {
  return Match.value(typeName).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

      return Option.liftPredicate(name, (global) => {
        return !hasVisibleTypeBinding(global, typeName, environment);
      });
    }),
    Match.discriminator('type')('TSQualifiedName', ({ left, right }) => {
      return Option.liftPredicate(right.name, () => {
        return isIdentifierNamed(left, GLOBAL_THIS);
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Read-only replacement for a type name that refers to a global mutable collection type, outside ambient modules.
 */
const readonlyReplacement = (context: Context, typeName: ESTree.Node): Option.Option<string> => {
  return pipe(
    globalTypeName(context, typeName),
    Option.filter(() => {
      return !isAmbient(typeName);
    }),
    Option.flatMap((name) => {
      return HashMap.get(READONLY_COLLECTIONS, name);
    }),
  );
};

/**
 * Reports a generic `Array<T>`, `Map<K, V>` or `Set<T>`, referenced as a type or extended by an interface; the fix
 * names its read-only counterpart instead.
 */
const checkCollectionReference = (context: Context, node: ESTree.Node, typeName: ESTree.Node) => {
  const replacement = readonlyReplacement(context, typeName);

  if (Option.isNone(replacement)) {
    return;
  }

  context.report({
    data: {
      replacement: replacement.value,
    },
    fix: (fixer) => {
      return fixer.replaceText(typeName, replacement.value);
    },
    messageId: 'readonlyCollection',
    node,
  });
};

/**
 * Reports a property or index signature of an object type that lacks the `readonly` modifier.
 */
const checkMember = (context: Context, node: ObjectTypeMember) => {
  if (node.readonly || !HashSet.has(OBJECT_TYPE_BODIES, node.parent.type) || isAmbient(node)) {
    return;
  }

  context.report({
    fix: (fixer) => {
      return fixer.insertTextBefore(node, 'readonly ');
    },
    messageId: 'readonlyMember',
    node,
  });
};

/**
 * The `readonly` modifier a mapped type is missing (`{ [K in Keys]: T }`) or removes (`{ -readonly [K in Keys]: T }`):
 * the token the fix changes, the `[` that opens the key or the `-` before `readonly`.
 */
const mutableMappedToken = (context: Context, node: ESTree.TSMappedType): Option.Option<ESTree.Token> => {
  return pipe(
    Option.fromNullishOr(context.sourceCode.getFirstToken(node)),
    Option.flatMap((brace) => {
      return Option.fromNullishOr(context.sourceCode.getTokenAfter(brace));
    }),
    Option.filter(() => {
      return node.readonly !== true && node.readonly !== '+';
    }),
  );
};

/**
 * Reports a mapped type whose members are not `readonly`; the fix adds the modifier or drops the `-` that removes it.
 */
const checkMappedType = (context: Context, node: ESTree.TSMappedType) => {
  const token = mutableMappedToken(context, node);

  if (Option.isNone(token) || isAmbient(node)) {
    return;
  }

  context.report({
    fix: (fixer) => {
      return Match.value(token.value.value).pipe(
        Match.when('-', () => {
          return fixer.remove(token.value);
        }),
        Match.orElse(() => {
          return fixer.insertTextBefore(token.value, 'readonly ');
        }),
      );
    },
    messageId: 'readonlyMember',
    node,
  });
};

/**
 * Requires immutable type declarations: interface and object type literal members are `readonly`, and array and
 * tuple types are `readonly T[]`, `ReadonlyArray<T>` or `readonly [A, B]`, and maps and sets are `ReadonlyMap<K, V>`
 * and `ReadonlySet<T>`, also through `globalThis` and as an interface's base. Mapped types are `readonly` too. The fix inserts the missing modifier;
 * `typescript/array-type` then normalizes `ReadonlyArray<T>` to `readonly T[]`.
 * Ambient module declarations are exempt because they mirror types that another package owns.
 */
export const readonlyTypes = defineRule({
  create: (context) => {
    return {
      TSArrayType: (node) => {
        checkSequence(context, node);
      },
      TSIndexSignature: (node) => {
        checkMember(context, node);
      },
      TSInterfaceHeritage: (node) => {
        checkCollectionReference(context, node, node.expression);
      },
      TSMappedType: (node) => {
        checkMappedType(context, node);
      },
      TSPropertySignature: (node) => {
        checkMember(context, node);
      },
      TSTupleType: (node) => {
        checkSequence(context, node);
      },
      TSTypeReference: (node) => {
        checkCollectionReference(context, node, node.typeName);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require readonly members, mapped types, arrays, tuples, maps and sets in type declarations.',
    },
    fixable: 'code',
    messages: {
      readonlyCollection: 'Declare this collection type as `{{replacement}}`.',
      readonlyMember: 'Declare interface and object type members as `readonly`.',
      readonlySequence: 'Declare array and tuple types as readonly (`readonly T[]`, `readonly [A, B]`).',
    },
    type: 'suggestion',
  },
});
