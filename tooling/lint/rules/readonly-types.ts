import { HashSet } from 'effect';
import { type Context, defineRule, type ESTree, type Fixer } from 'vite-plus/lint/plugins';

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
 * Whether a node lies inside an ambient module (`declare module '…'`, `declare global`, `declare namespace`).
 * Such declarations describe or augment types owned by another package and must keep that package's shape.
 */
const isAmbient = (node: ESTree.Node): boolean => {
  if (node.type === 'TSModuleDeclaration' && node.declare) {
    return true;
  }

  if (node.type === 'Program') {
    return false;
  }

  return isAmbient(node.parent);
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

  context.report({ fix: prefixReadonly(context, node), messageId: 'readonlySequence', node });
};

/**
 * Reports a generic `Array<T>` reference; the fix names `ReadonlyArray<T>` instead.
 */
const checkArrayReference = (context: Context, node: ESTree.TSTypeReference) => {
  if (node.typeName.type !== 'Identifier' || node.typeName.name !== 'Array' || isAmbient(node)) {
    return;
  }

  const { typeName } = node;

  context.report({
    fix: (fixer) => {
      return fixer.replaceText(typeName, 'ReadonlyArray');
    },
    messageId: 'readonlySequence',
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
 * tuple types are `readonly T[]`, `ReadonlyArray<T>` or `readonly [A, B]`. The fix inserts the missing modifier;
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
        checkArrayReference(context, node);
      },
    };
  },
  meta: {
    fixable: 'code',
    messages: {
      readonlyMember: 'Declare interface and object type members as `readonly`.',
      readonlySequence: 'Declare array and tuple types as readonly (`readonly T[]`, `readonly [A, B]`).',
    },
  },
});
