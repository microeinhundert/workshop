import { Function, HashMap, HashSet, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree, type Fixer } from 'vite-plus/lint/plugins';

import { checkWrapper, globalTypeName, TIGHT_PARENTS, wrapperKind } from '../../shared/lib/readonly-wrappers.ts';

/**
 * Array and tuple type nodes, which describe mutable sequences unless prefixed with `readonly`.
 */
type SequenceType = ESTree.TSArrayType | ESTree.TSTupleType;

/**
 * Members of an object type that can carry the `readonly` modifier.
 */
type ObjectTypeMember = ESTree.TSIndexSignature | ESTree.TSPropertySignature;

/**
 * Bodies that declare the members of an object type: interfaces and object type literals.
 * Index signatures in class bodies are left to the class rules.
 */
const OBJECT_TYPE_BODIES = HashSet.make('TSInterfaceBody', 'TSTypeLiteral');

/**
 * Global collection types with in-place writes, by the read-only type that replaces them. `Array` is read-only as
 * `ReadonlyArray` only where a type is extended: elsewhere the wrappers replace it with `readonly T[]`.
 */
const READONLY_COLLECTIONS = HashMap.make(['Array', 'ReadonlyArray'], ['Map', 'ReadonlyMap'], ['Set', 'ReadonlySet']);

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
 * Whether an array type is the rest element of a tuple (`[A, ...B[]]`), which the tuple's own `readonly` covers.
 */
const isRestElement = (node: SequenceType): boolean => {
  return node.parent.type === 'TSRestType';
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
  if (isReadonlyOperand(node) || isRestElement(node) || isAmbient(node)) {
    return;
  }

  context.report({
    fix: prefixReadonly(context, node),
    messageId: 'readonlySequence',
    node,
  });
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
 * Reports a generic `Map<K, V>` or `Set<T>`, referenced as a type, or an `Array<T>` extended by an interface; the fix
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
 * Reports a type reference: a wrapper that stands in for the `readonly` modifier, or a mutable `Map` or `Set`.
 */
const checkReference = (context: Context, node: ESTree.TSTypeReference) => {
  if (isAmbient(node)) {
    return;
  }

  Option.match(wrapperKind(context, node), {
    onNone: () => {
      checkCollectionReference(context, node, node.typeName);
    },
    onSome: (kind) => {
      checkWrapper(context, node, kind);
    },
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
 * Requires immutable type declarations, with the `readonly` modifier as the only way to write one: interface and object
 * type literal members are `readonly`, and array and tuple types are `readonly T[]` and `readonly [A, B]`. Maps and sets
 * are `ReadonlyMap<K, V>` and `ReadonlySet<T>` (TypeScript has no modifier form for them), also through `globalThis` and
 * as an interface's base. Mapped types are `readonly` too. The fix inserts the missing modifier and replaces the
 * wrappers that stand in for it:
 *
 * - `ReadonlyArray<T>` and `Array<T>` become `readonly T[]`, and Effect's `Array.NonEmptyReadonlyArray<T>` becomes
 *   `readonly [T, ...T[]]`;
 * - `Record<K, V>`, `Readonly<Record<K, V>>` and Effect's `Record.ReadonlyRecord<K, V>` become `{ readonly [key: string]: V }`
 *   for a `string`, `number` or `symbol` key and `{ readonly [Key in K]: V }` for any other key, except a `keyof T` key,
 *   which a mapped type would make optional where `T` is, so it is reported without a fix;
 * - `Readonly<{ … }>` becomes the object type with `readonly` members, and `Readonly<Named>` of an interface or an
 *   object type alias declared in the file becomes `Named`;
 * - any other `Readonly<T>` (a type parameter, an imported name, a class, another package's type) is reported without a
 *   fix, to be written
 *   `{ readonly [K in keyof T]: T[K] }`.
 *
 * Effect's names resolve through imports and aliases, and a local type named `Record` or `Readonly` is left alone.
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
        checkReference(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the readonly modifier on members, mapped types, arrays and tuples, and readonly maps and sets, in type declarations.',
    },
    fixable: 'code',
    messages: {
      arrayWrapper: 'Declare this array type as `readonly T[]`, not `{{wrapper}}<T>`.',
      nonEmptyWrapper: 'Declare this non-empty array type as `readonly [T, ...T[]]`, not `{{wrapper}}<T>`.',
      readonlyCollection: 'Declare this collection type as `{{replacement}}`.',
      readonlyGeneric: 'Declare this type with the `readonly` modifier, as `{ readonly [K in keyof T]: T[K] }`, not `{{wrapper}}<T>`.',
      readonlyMember: 'Declare interface and object type members as `readonly`.',
      readonlyRecordWrapper:
        'Declare this record type as `{ readonly [key: string]: V }` (`string`, `number` or `symbol` keys) or `{ readonly [Key in K]: V }`, not `{{wrapper}}<Record<K, V>>`; a named dictionary is the alias `type Name = { readonly [Key in string]: V }`.',
      readonlySequence: 'Declare array and tuple types as readonly (`readonly T[]`, `readonly [A, B]`).',
      readonlyWrapper: 'Declare the members of this type as `readonly`, not through `{{wrapper}}<…>`.',
      recordWrapper: 'Declare this record type as `{ readonly [key: string]: V }` (`string`, `number` or `symbol` keys) or `{ readonly [Key in K]: V }`, not `{{wrapper}}<K, V>`.',
    },
    type: 'suggestion',
  },
});
