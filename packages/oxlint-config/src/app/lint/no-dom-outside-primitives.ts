import { Array, Function, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type Reference, type SourceCode } from 'vite-plus/lint/plugins';

import { isAbortSignal } from '../../shared/lib/abort-signal.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { destructuredPath, globalReferences, isReferenceTo, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The browser globals that reach the document, the window or their observers.
 */
const DOM_GLOBALS: readonly string[] = [
  'cancelAnimationFrame',
  'customElements',
  'document',
  'getComputedStyle',
  'history',
  'innerWidth',
  'IntersectionObserver',
  'location',
  'matchMedia',
  'MutationObserver',
  'navigator',
  'PerformanceObserver',
  'requestAnimationFrame',
  'requestIdleCallback',
  'ResizeObserver',
  'visualViewport',
  'window',
];

/**
 * The members of `navigator` a Worker has too, which reach no document or window.
 */
const WORKER_NAVIGATOR_MEMBERS: readonly string[] = ['hardwareConcurrency', 'language', 'languages', 'userAgent'];

/**
 * The event target methods an `AbortSignal` has too, which Workers have.
 */
const EVENT_TARGET_METHODS: readonly string[] = ['addEventListener', 'dispatchEvent', 'removeEventListener'];

/**
 * The methods only DOM nodes and event targets have.
 */
const DOM_METHODS: readonly string[] = [
  ...EVENT_TARGET_METHODS,
  'animate',
  'appendChild',
  'attachShadow',
  'closest',
  'focus',
  'getBoundingClientRect',
  'getElementById',
  'getElementsByClassName',
  'getElementsByTagName',
  'querySelector',
  'querySelectorAll',
  'scrollIntoView',
  'setAttribute',
];

/**
 * The properties only DOM nodes have.
 */
const DOM_PROPERTIES: readonly string[] = ['classList', 'innerHTML'];

/**
 * The `HtmlCommand` functions of Effect UI that share a name with a DOM method: they are Commands the runtime runs
 * against the element a ref names, so a component that calls them touches no DOM.
 */
const HTML_COMMANDS: readonly string[] = ['HtmlCommand.focus', 'HtmlCommand.scrollIntoView', 'focus', 'scrollIntoView'];

/**
 * Whether a member reads one of the given names.
 */
const readsMemberIn = (member: ESTree.MemberExpression, names: readonly string[]): boolean => {
  return Option.exists(memberName(member), (name) => {
    return Array.contains(names, name);
  });
};

/**
 * Whether a node is the owner of a member read a Worker's `navigator` has too: `navigator.userAgent`.
 */
const ownsWorkerNavigatorMember = (node: ESTree.Node): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return member.object === node && readsMemberIn(member, WORKER_NAVIGATOR_MEMBERS);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a member calls an event target method of an abort signal, which Workers have: `signal.addEventListener`,
 * `controller.signal.removeEventListener`, the listener of a `const` that holds a signal or of a binding declared
 * `AbortSignal`. A receiver that only has a name ending in `signal` (`designSignal`) is not one.
 */
const isSignalListener = (sourceCode: SourceCode, member: ESTree.MemberExpression): boolean => {
  return readsMemberIn(member, EVENT_TARGET_METHODS) && isAbortSignal(sourceCode, member.object);
};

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
  if (identifier.type !== 'Identifier' || !Array.contains(DOM_GLOBALS, identifier.name) || ownsWorkerNavigatorMember(identifier)) {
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
  if (isReferenceTo(references, member.object, DOM_GLOBALS) || ownsWorkerNavigatorMember(member)) {
    return Option.none();
  }

  return Option.filter(referencePath(references, member), isDomGlobal);
};

/**
 * Whether a callee is `focus` or `scrollIntoView` of Effect UI's `HtmlCommand`, as `HtmlCommand.focus(ref, …)` or under
 * a local name of the module or the function.
 */
const isHtmlCommand = (sourceCode: SourceCode, callee: ESTree.MemberExpression): boolean => {
  return isReferenceTo(packageReferences(sourceCode, '@effect/ui/html', '@effect/ui/html/HtmlCommand'), callee, HTML_COMMANDS);
};

/**
 * The name of the method a call calls when only DOM nodes and event targets have it, at the member that names it; none
 * for an abort signal's listener.
 */
const domMethod = (sourceCode: SourceCode, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  const { callee } = call;

  if (callee.type !== 'MemberExpression' || !readsMemberIn(callee, DOM_METHODS) || isSignalListener(sourceCode, callee) || isHtmlCommand(sourceCode, callee)) {
    return Option.none();
  }

  return Option.some(callee.property);
};

/**
 * Reports a read or a write of a property only DOM nodes have, at the member that names it.
 */
const reportDomProperty = (context: Context, member: ESTree.MemberExpression) => {
  if (!readsMemberIn(member, DOM_PROPERTIES)) {
    return;
  }

  context.report({
    messageId: 'domMethod',
    node: member.property,
  });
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
  Option.match(domMethod(context.sourceCode, call), {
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
 * (`document`, `window`, `location`, `matchMedia`, the observers, …), directly, from a global owner (`globalThis.document`)
 * or destructured from one (`const { document } = globalThis`), a call of a method only DOM nodes and event targets have
 * (`querySelector`, `addEventListener`, `focus`, …) and a property only DOM nodes have (`innerHTML`, `classList`). What a
 * Worker has too stays allowed: the `navigator` members `userAgent` and its kind, and an abort signal's listeners. A component draws with its view helper and reaches the element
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
        reportDomProperty(context, node);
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
      domGlobal: '`{{name}}` reaches the DOM. Draw with the view helper, and reach the element through a mount or a primitive of `@microeinhundert/studio-ui`.',
      domMethod: 'This reaches the DOM. Draw with the view helper, and reach the element through a mount or a primitive of `@microeinhundert/studio-ui`.',
    },
    type: 'problem',
  },
});
