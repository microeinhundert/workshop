import { Array, Function, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type Reference, type SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';

/**
 * The browser globals that reach the document, the window or their observers.
 */
const DOM_GLOBALS: readonly string[] = ['cancelAnimationFrame', 'document', 'getComputedStyle', 'IntersectionObserver', 'matchMedia', 'MutationObserver', 'navigator', 'requestAnimationFrame', 'ResizeObserver', 'window'];

/**
 * The methods only DOM nodes and event targets have.
 */
const DOM_METHODS: readonly string[] = ['addEventListener', 'animate', 'attachShadow', 'getBoundingClientRect', 'getElementById', 'getElementsByClassName', 'getElementsByTagName', 'querySelector', 'querySelectorAll', 'removeEventListener', 'scrollIntoView'];

/**
 * Whether a reference resolves to no binding, or to one that has no declaration.
 */
const isUndeclared = ({ resolved }: Reference): boolean => {
  return Predicate.isNull(resolved) || Array.isReadonlyArrayEmpty(resolved.defs);
};

/**
 * Whether an identifier reads a DOM global: a reference, rather than a member or key name, that no binding of the
 * module declares.
 */
const readsDomGlobal = (sourceCode: SourceCode, identifier: ESTree.Node): boolean => {
  if (identifier.type !== 'Identifier' || !Array.contains(DOM_GLOBALS, identifier.name)) {
    return false;
  }

  return Array.some(sourceCode.getScope(identifier).references, (reference) => {
    return reference.identifier === identifier && isUndeclared(reference);
  });
};

/**
 * The name of the method a call calls when only DOM nodes and event targets have it, at the member that names it.
 */
const domMethod = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const { callee } = call;

  if (
    callee.type !== 'MemberExpression' ||
    !Option.exists(memberName(callee), (name) => {
      return Array.contains(DOM_METHODS, name);
    })
  ) {
    return Option.none();
  }

  return Option.some(callee.property);
};

/**
 * Keeps the DOM behind the UI kit's primitives: a read of a browser global that reaches the document or the window
 * (`document`, `window`, `matchMedia`, the observers, …) and a call of a method only DOM nodes and event targets have
 * (`querySelector`, `addEventListener`, `animate`, …). A component draws with its view helper and reaches the element
 * through a mount or a primitive; the primitives, the kit's DOM helpers and the page's boot modules, which hand the
 * document to Effect UI, are exempt in the lint configuration.
 */
export const noDomOutsidePrimitives = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        Option.match(domMethod(node), {
          onNone: Function.constVoid,
          onSome: (method) => {
            context.report({
              messageId: 'domMethod',
              node: method,
            });
          },
        });
      },
      Identifier: (node) => {
        if (!readsDomGlobal(context.sourceCode, node)) {
          return;
        }

        context.report({
          data: {
            name: node.name,
          },
          messageId: 'domGlobal',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow DOM globals and DOM methods outside the UI kit primitives and the browser boundaries.',
    },
    messages: {
      domGlobal: '`{{name}}` reaches the DOM. Draw with the view helper, and reach the element through a mount or a primitive of `@studio/ui`.',
      domMethod: 'This reaches the DOM. Draw with the view helper, and reach the element through a mount or a primitive of `@studio/ui`.',
    },
    type: 'problem',
  },
});
