import { Function, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { parentOfType } from '../../shared/lib/node-types.ts';

/**
 * The name the Effect UI HTML builder goes by. `input.form` (an element's form) and `document.forms` cannot be told
 * apart from the builder by syntax, so only this name is judged.
 */
const BUILDER_NAME = 'h';

/**
 * Whether a member is named `form` on the builder identifier: `h.form`.
 */
const isBuilderMember = (member: ESTree.MemberExpression): boolean => {
  return member.object.type === 'Identifier' && member.object.name === BUILDER_NAME;
};

/**
 * Whether a call is `<owner>.root(…)`.
 */
const isRootCall = (call: ESTree.CallExpression): boolean => {
  return call.callee.type === 'MemberExpression' && isMemberNamed(call.callee, 'root');
};

/**
 * Whether a node reads a member of `node`: `h.form.class` of `h.form`.
 */
const readsMemberOf = (parent: ESTree.Node, node: ESTree.Node): boolean => {
  return parent.type === 'MemberExpression' && parent.object === node;
};

/**
 * Whether a node calls `node`: `h.form.class(…)` of `h.form.class`.
 */
const callsMember = (parent: ESTree.Node, node: ESTree.Node): boolean => {
  return parent.type === 'CallExpression' && parent.callee === node;
};

/**
 * Whether a node continues the builder chain of `node`: a member read on it (`h.form.class`) or a call of that member
 * (`h.form.class(…)`).
 */
const continuesChain = (parent: ESTree.Node, node: ESTree.Node): boolean => {
  return readsMemberOf(parent, node) || callsMember(parent, node);
};

/**
 * The outermost node of the builder chain a node starts: `h.form.class('signup')` for `h.form` in it.
 */
const chainEnd = (node: ESTree.Node): ESTree.Node => {
  return pipe(
    Option.fromNullishOr(node.parent),
    Option.filter((parent) => {
      return continuesChain(parent, node);
    }),
    Option.match({
      onNone: Function.constant(node),
      onSome: chainEnd,
    }),
  );
};

/**
 * Whether a member starts the builder chain that is the first argument of a `.root(…)` call, which is how the kit's
 * `Form` part is applied (`form.root(h.form)`, `form.root(h.form.class('signup'))`).
 */
const isKitRootArgument = (member: ESTree.MemberExpression): boolean => {
  const end = chainEnd(member);

  return pipe(
    parentOfType(end, 'CallExpression'),
    Option.filter(isRootCall),
    Option.exists((call) => {
      return call.arguments[0] === end;
    }),
  );
};

/**
 * Whether a member is the builder's `form` tag: `h.form`.
 */
const isBuilderForm = (member: ESTree.MemberExpression): boolean => {
  return isBuilderMember(member) && isMemberNamed(member, 'form');
};

/**
 * Reports an `h.form` that is not handed to the kit's `Form` root part as `form.root(h.form)`. The Studio's `Form` of
 * `@studio/ui` applies that part, so a bare `<form>` misses `novalidate`, the `Submitted` event with the named fields
 * and the focus on the first invalid control after a submit.
 */
export const preferKitForm = defineRule({
  create: (context) => {
    return {
      MemberExpression: (node) => {
        if (isBuilderForm(node) && !isKitRootArgument(node)) {
          context.report({
            messageId: 'bareForm',
            node: node.property,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the `<form>` builder to be drawn through the `Form` of `@studio/ui`.',
    },
    messages: {
      bareForm:
        "Draw the form through `Form` of `@studio/ui` (`@studio/ui/shared/ui/form/form.ts`), which applies Effect UI kit's `Form` root part: `novalidate`, a `Submitted` event with the named fields, and focus on the first invalid control after a submit.",
    },
    type: 'suggestion',
  },
});
