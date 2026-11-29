import type { Predicate } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isDestructuredReferenceTo, isReferenceTo, packageAndGlobalReferences } from './references.ts';

/**
 * What a rule that bans members of imported modules reports: the qualified members (`Effect.runPromise`), the
 * diagnostic and its id, the rule's description and, when some modules may read the members, which (`allowsFile`, by
 * file name).
 */
interface BannedMembers {
  readonly allowsFile?: Predicate.Predicate<string>;
  readonly description: string;
  readonly members: readonly string[];
  readonly message: string;
  readonly messageId: string;
}

/**
 * The package the banned members are exported from, whose imports a rule resolves.
 */
const PACKAGE = 'effect';

/**
 * The rule's visitors: each import of a banned member by name, each destructuring of one, and each read of one.
 */
const bannedReads = (context: Context, { members, messageId }: BannedMembers) => {
  const references = packageAndGlobalReferences(context.sourceCode, PACKAGE);

  /**
   * Reports a node when it holds.
   */
  const reportWhen = (holds: boolean, node: ESTree.Node) => {
    if (!holds) {
      return;
    }

    context.report({
      messageId,
      node,
    });
  };

  return {
    ImportSpecifier: (node: ESTree.ImportSpecifier) => {
      reportWhen(isReferenceTo(references, node.local, members), node);
    },
    MemberExpression: (node: ESTree.MemberExpression) => {
      reportWhen(isReferenceTo(references, node, members), node);
    },
    Property: (node: ESTree.Node) => {
      reportWhen(isDestructuredReferenceTo(references, node, members), node);
    },
  };
};

/**
 * A rule that reports every read of the given qualified members, called or passed as a value, however the reference
 * reaches it (`referencePath`): `Owner.member`, through an aliased or a namespace import of the package
 * (`import * as Fx from 'effect/Effect'` then `Fx.runPromise`, `import * as effect from 'effect'` then
 * `effect.Effect.runPromise`), through a TypeScript wrapper, or imported or destructured by name
 * (`import { runPromise } from 'effect/Effect'`, reported at the import; `const { runPromise } = Effect`, reported at
 * the destructuring).
 */
export const bannedMembersRule = (banned: BannedMembers) => {
  return defineRule({
    create: (context) => {
      if (banned.allowsFile?.(context.filename) === true) {
        return {};
      }

      return bannedReads(context, banned);
    },
    meta: {
      docs: {
        description: banned.description,
      },
      messages: {
        [banned.messageId]: banned.message,
      },
      type: 'problem',
    },
  });
};
