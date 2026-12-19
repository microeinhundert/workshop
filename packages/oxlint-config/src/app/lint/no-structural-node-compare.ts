import { Array, Option, Predicate, String } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageReferences } from '../../shared/lib/references.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';

/**
 * The functions that compare two values by structure (`Equal.equals`) or look one up in a container by it.
 */
const STRUCTURAL_COMPARISONS = ['Array.contains', 'Equal.equals', 'Option.contains'];

/**
 * Whether the text of a type annotation names a type of the syntax tree (`ESTree.Node`, `ESTree.Identifier`, an array
 * or an option of them).
 */
const namesSyntaxTreeType = (annotation: string): boolean => {
  return String.includes(annotation, 'ESTree.');
};

/**
 * Whether a binding is declared with a type of the syntax tree: a parameter or a variable annotated with one.
 */
const isAnnotatedNode = (sourceCode: SourceCode, argument: ESTree.Argument): boolean => {
  return Option.exists(resolveExpressionBinding(sourceCode, argument), (variable) => {
    return Array.some(variable.defs, ({ name }) => {
      return Option.exists(Option.fromNullishOr(Predicate.hasProperty(name, 'typeAnnotation') ? name.typeAnnotation : null), (annotation) => {
        return Predicate.isObject(annotation) && namesSyntaxTreeType(sourceCode.getText(annotation));
      });
    });
  });
};

/**
 * Requires nodes of the syntax tree to be compared by identity (`containsNode` and `listContainsNode` of
 * `node-types.ts`), not with `Option.contains`, `Array.contains` or `Equal.equals`, which compare structure: a node
 * links to its parent, so the comparison walks the whole tree through the links, and caches its result on objects that
 * a later mutation of the tree can leave stale. It reads the arguments that are a binding annotated with an `ESTree`
 * type; a value whose type is only inferred is not found (`docs/accepted-gaps.md`).
 */
export const noStructuralNodeCompare = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, STRUCTURAL_COMPARISONS)) {
          return;
        }

        if (
          !Array.some(node.arguments, (argument) => {
            return isAnnotatedNode(context.sourceCode, argument);
          })
        ) {
          return;
        }

        context.report({
          messageId: 'structuralNodeCompare',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow comparing syntax-tree nodes by structure with `Option.contains`, `Array.contains` or `Equal.equals`; compare them by identity.',
    },
    messages: {
      structuralNodeCompare:
        'This compares syntax-tree nodes by structure, which walks the tree through the parent links and caches on objects a later edit can leave stale. Compare them by identity: `containsNode(option, node)` for an `Option` and `listContainsNode(nodes, node)` for a list, from `shared/lib/node-types.ts`, or `===` for two nodes.',
    },
    type: 'problem',
  },
});
