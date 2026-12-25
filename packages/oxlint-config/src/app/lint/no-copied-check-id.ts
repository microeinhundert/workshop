import { Option, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { staticString } from '../../shared/lib/static-name.ts';

/**
 * The id of a check of `effect/Schema`.
 */
const CHECK_ID = /^effect\/schema\/\w/u;

/**
 * Reports a string that is the id of a check of Effect.
 */
const reportCopy = (context: Context, node: ESTree.Node) => {
  const copied = Option.flatMap(staticString(node), String.match(CHECK_ID));

  if (Option.isSome(copied)) {
    context.report({
      messageId: 'copiedCheckId',
      node,
    });
  }
};

/**
 * Bans the id of a check of `effect/Schema` written by hand (`'effect/schema/isInt'`): `SchemaRepresentation` exports a
 * reviver per check that carries it, which a rename would break the build of.
 */
export const noCopiedCheckId = defineRule({
  create: (context) => {
    return {
      Literal: (node) => {
        reportCopy(context, node);
      },
      TemplateLiteral: (node) => {
        reportCopy(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow the id of a check of effect/Schema written by hand; its reviver of SchemaRepresentation carries it.',
    },
    messages: {
      copiedCheckId: 'This copies the id of a check of `effect/Schema` by hand, which no type ties to the check, so a renamed id fails in silence. Read it from the check’s reviver: `SchemaRepresentation.isIntReviver.id` of `effect`.',
    },
    type: 'problem',
  },
});
