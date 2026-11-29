import { Array, Function, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type Reference, type SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { destructuredPath, globalReferences, referencePath, type References } from '../../shared/lib/references.ts';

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
 * Whether a path is one of the DOM globals.
 */
const isDomGlobal = (path: string): boolean => {
  return Array.contains(DOM_GLOBALS, path);
};

/**
 * The DOM global a member reads from a global owner (`globalThis.document`, `self.matchMedia`); none for any other
 * member, and for one read from a DOM global itself (`window.document`), whose owner is reported already.
 */
const memberDomGlobal = (references: References, member: ESTree.MemberExpression): Option.Option<string> => {
  if (Option.exists(referencePath(references, member.object), isDomGlobal)) {
    return Option.none();
  }

  return Option.filter(referencePath(references, member), isDomGlobal);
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
 * Reports a DOM global a node reads or destructures, when it reads one.
 */
const reportDomGlobal = (context: Context, node: ESTree.Node, name: Option.Option<string>) => {
  Option.match(name, {
    onNone: Function.constVoid,
    onSome: (global) => {
      context.report({
        data: {
          name: global,
        },
        messageId: 'domGlobal',
        node,
      });
    },
  });
};

/**
 * Reports a call of a method only DOM nodes and event targets have, at the member that names it.
 */
const reportDomMethod = (context: Context, call: ESTree.CallExpression) => {
  Option.match(domMethod(call), {
    onNone: Function.constVoid,
    onSome: (method) => {
      context.report({
        messageId: 'domMethod',
        node: method,
      });
    },
  });
};

/**
 * Keeps the DOM behind the UI kit's primitives: a read of a browser global that reaches the document or the window
 * (`document`, `window`, `matchMedia`, the observers, …), directly, from a global owner (`globalThis.document`) or
 * destructured from one (`const { document } = globalThis`), and a call of a method only DOM nodes and event targets have
 * (`querySelector`, `addEventListener`, `animate`, …). A component draws with its view helper and reaches the element
 * through a mount or a primitive; the primitives, the kit's DOM helpers and the page's boot modules, which hand the
 * document to Effect UI, are exempt in the lint configuration.
 */
export const noDomOutsidePrimitives = defineRule({
  create: (context) => {
    const references = globalReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        reportDomMethod(context, node);
      },
      Identifier: (node) => {
        reportDomGlobal(
          context,
          node,
          Option.liftPredicate(node.name, () => {
            return readsDomGlobal(context.sourceCode, node);
          }),
        );
      },
      MemberExpression: (node) => {
        reportDomGlobal(context, node, memberDomGlobal(references, node));
      },
      Property: (node) => {
        reportDomGlobal(context, node, Option.filter(destructuredPath(references, node), isDomGlobal));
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
