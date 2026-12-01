import { Array, Option, pipe, String } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed, memberName } from '../../shared/lib/member-name.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isNodeOfType, parentOfType } from '../../shared/lib/node-types.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * The prefix of a prop that is only a seed: read in `init`, never kept in step with the parent.
 */
const SEED_PREFIX = 'initial';

/**
 * Whether a node is a function.
 */
const isFunction = (node: ESTree.Node): node is ESTree.ArrowFunctionExpression | ESTree.Function => {
  return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
};

/**
 * The name of the first parameter of a function, when it is a plain identifier.
 */
const firstParameter = (fn: ESTree.ArrowFunctionExpression | ESTree.Function): Option.Option<string> => {
  return pipe(
    Array.head(fn.params),
    Option.filter(isNodeOfType('Identifier')),
    Option.map(({ name }) => {
      return name;
    }),
  );
};

/**
 * Whether a node is the function that is the value of an `init` property.
 */
const isInitFunction = (node: ESTree.Node): boolean => {
  if (!isFunction(node)) {
    return false;
  }

  return Option.exists(parentOfType(node, 'Property'), (property) => {
    return Option.contains(staticKeyName(property), 'init');
  });
};

/**
 * The function that is the value of an `init` property and encloses a node, when there is one.
 */
const enclosingInit = (node: ESTree.Node): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
  return pipe(ancestorsBelowProgram(node), Array.findFirst(isInitFunction), Option.filter(isFunction));
};

/**
 * The prop a member reads from the first parameter of `init`: `x` of `$.props.x`, or of `$.props.x.y`.
 */
const readProp = (member: ESTree.MemberExpression, parameter: string): Option.Option<string> => {
  const { object } = member;

  if (object.type !== 'MemberExpression' || !isMemberNamed(object, 'props')) {
    return Option.none();
  }

  return Option.filter(memberName(member), () => {
    return object.object.type === 'Identifier' && object.object.name === parameter;
  });
};

/**
 * Bans a component's `init` that reads a prop other than a seed (`initial…`) into the Model: `init: ($) => ({ name:
 * $.props.collection.name })`. A Model holds what the person did, never a copy of what the parent passes, and `init`
 * runs once, so the copy goes stale when the prop changes. Key the child on the prop so that it mounts anew, or read
 * the prop where it is drawn; a prop that is only the starting value is named `initial…`.
 */
export const noPropCopyInInit = defineRule({
  create: (context) => {
    return {
      MemberExpression: (node) => {
        const reported = Option.exists(enclosingInit(node), (init) => {
          return Option.exists(firstParameter(init), (parameter) => {
            return Option.exists(readProp(node, parameter), (prop) => {
              return !pipe(prop, String.startsWith(SEED_PREFIX));
            });
          });
        });

        if (!reported) {
          return;
        }

        context.report({
          messageId: 'propCopy',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow an init that copies a prop into the Model unless the prop is a seed named initial*.',
    },
    messages: {
      propCopy:
        'A Model holds what the person did, never a copy of a prop: `init` runs once, so the copy goes stale when the prop changes. Key the component on the prop so that it mounts anew, or read the prop where it is drawn; a prop that only seeds the Model is named `initial…`.',
    },
    type: 'problem',
  },
});
