import { Array, Boolean, Function, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { BUILDER_NAME, chainTag } from '../../shared/lib/builder-chain-tag.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { parentOfType } from '../../shared/lib/node-types.ts';

/**
 * The methods of a form element, which `input.form.submit()` calls on the form an input belongs to.
 */
const FORM_ELEMENT_METHODS = ['checkValidity', 'reportValidity', 'requestSubmit', 'reset', 'submit'];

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
 * Whether a `form` member is used as a builder tag: called (`html.form(…)`) or continued by a builder method
 * (`html.form.class(…)`), which no property of a form element is.
 */
const isUsedAsTag = (member: ESTree.MemberExpression): boolean => {
  const { parent } = member;

  if (callsMember(parent, member)) {
    return true;
  }

  if (!readsMemberOf(parent, member) || parent.type !== 'MemberExpression') {
    return false;
  }

  return (
    callsMember(parent.parent, parent) &&
    !Array.some(FORM_ELEMENT_METHODS, (method) => {
      return isMemberNamed(parent, method);
    })
  );
};

/**
 * Whether a member's object is an identifier.
 */
const isOnIdentifier = (member: ESTree.MemberExpression): boolean => {
  return member.object.type === 'Identifier';
};

/**
 * Whether a member is read on the builder's own name, `h`.
 */
const isOnBuilderName = (member: ESTree.MemberExpression): boolean => {
  return member.object.type === 'Identifier' && member.object.name === BUILDER_NAME;
};

/**
 * Whether a member is named `form` on the builder, under whatever identifier the view names it. `input.form` (an
 * element's form) and `document.forms` cannot be told apart from the builder by syntax, so the builder is judged by
 * its name `h` alone, and any other identifier only where the member is used as a tag.
 */
const isBuilderMember = (member: ESTree.MemberExpression): boolean => {
  return pipe(isOnIdentifier(member), Boolean.and(Option.contains(chainTag(member), 'form')), Boolean.and(isOnBuilderName(member) || isUsedAsTag(member)));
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
 * Reports an `h.form` that is not handed to the kit's `Form` root part as `form.root(h.form)`. A form component built on
 * the kit applies that part, so a bare `<form>` misses `novalidate`, the `Submitted` event with the named fields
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
      description: 'Require the `<form>` builder to be drawn through the `Form` of `@microeinhundert/studio-ui`.',
    },
    messages: {
      bareForm:
        "Draw the form through `Form` of `@microeinhundert/studio-ui` (`@microeinhundert/studio-ui/shared/ui/form/form.ts`), which applies Effect UI kit's `Form` root part: `novalidate`, a `Submitted` event with the named fields, and focus on the first invalid control after a submit.",
    },
    type: 'suggestion',
  },
});
