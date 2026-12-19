import { Array, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType, isRuntimeFunction, listContainsNode } from '../../shared/lib/node-types.ts';
import { typeArgument, typeReferenceName } from '../../shared/lib/type-references.ts';

/**
 * Whether an `Extract<Union, { … }>` reference picks its member by an object type written inline.
 */
const extractsByLiteral = (reference: ESTree.TSTypeReference): boolean => {
  return Option.contains(typeReferenceName(reference), 'Extract') && Option.exists(typeArgument(reference, 1), isNodeOfType('TSTypeLiteral'));
};

/**
 * Whether a function holds the node as its result annotation or as one of its parameters.
 */
const holdsInSignature = (owner: ESTree.Node, node: ESTree.Node): boolean => {
  if (!isRuntimeFunction(owner)) {
    return false;
  }

  return owner.returnType === node || listContainsNode(owner.params, node);
};

/**
 * Whether a node is the annotation of a function's parameter or the annotation of its result.
 */
const annotatesSignature = (node: ESTree.Node): boolean => {
  const { parent } = node;

  if (node.type !== 'TSTypeAnnotation' || Predicate.isNull(parent)) {
    return false;
  }

  if (holdsInSignature(parent, node)) {
    return true;
  }

  return !Predicate.isNull(parent.parent) && holdsInSignature(parent.parent, parent);
};

/**
 * Requires an `Extract<Union, { … }>` written in a function's parameter or result annotation to name its member as a
 * module-level alias instead: the formatter breaks the inline object type over several lines, and
 * `max-lines-per-function` counts them.
 */
export const noInlineExtract = defineRule({
  create: (context) => {
    return {
      TSTypeReference: (reference) => {
        if (extractsByLiteral(reference) && Array.some(ancestorsBelowProgram(reference), annotatesSignature)) {
          context.report({
            messageId: 'inlineExtract',
            node: reference,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `Extract<Union, { … }>` with an inline object type in a function parameter or result annotation; name the member as a module-level alias.',
    },
    messages: {
      inlineExtract: "Name the member as a module-level alias (`type Started = Extract<Event, { readonly _tag: 'Started' }>`): the formatter breaks an inline `Extract` over several lines, which `max-lines-per-function` counts.",
    },
    type: 'suggestion',
  },
});
