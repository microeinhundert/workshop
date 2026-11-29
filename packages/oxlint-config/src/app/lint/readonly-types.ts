import { Function, HashMap, HashSet, Match, Option } from 'effect';
import { type Context, defineRule, type ESTree, type Fixer } from 'vite-plus/lint/plugins';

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
 * Read-only replacement for a reference to a global mutable collection type, unless a local declaration shadows it.
 */
const readonlyReplacement = (context: Context, node: ESTree.TSTypeReference): Option.Option<string> => {
  if (node.typeName.type !== 'Identifier' || isAmbient(node)) {
    return Option.none();
  }

  const { name } = node.typeName;
  const environment = createTypeAliasEnvironment(context.sourceCode.ast, context.sourceCode.visitorKeys);

  return Option.filter(HashMap.get(READONLY_COLLECTIONS, name), () => {
    return !hasVisibleTypeBinding(name, node, environment);
  });
};

/**
 * Reports a generic `Array<T>`, `Map<K, V>` or `Set<T>` reference; the fix names its read-only counterpart instead.
 */
const checkCollectionReference = (context: Context, node: ESTree.TSTypeReference) => {
  const replacement = readonlyReplacement(context, node);

  if (Option.isNone(replacement)) {
    return;
  }

  const { typeName } = node;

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
 * Requires immutable type declarations: interface and object type literal members are `readonly`, and array and
 * tuple types are `readonly T[]`, `ReadonlyArray<T>` or `readonly [A, B]`, and maps and sets are `ReadonlyMap<K, V>`
 * and `ReadonlySet<T>`. The fix inserts the missing modifier;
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
      TSPropertySignature: (node) => {
        checkMember(context, node);
      },
      TSTupleType: (node) => {
        checkSequence(context, node);
      },
      TSTypeReference: (node) => {
        checkCollectionReference(context, node);
      },
    };
  },
  meta: {
    fixable: 'code',
    messages: {
      readonlyCollection: 'Declare this collection type as `{{replacement}}`.',
      readonlyMember: 'Declare interface and object type members as `readonly`.',
      readonlySequence: 'Declare array and tuple types as readonly (`readonly T[]`, `readonly [A, B]`).',
    },
  },
});
