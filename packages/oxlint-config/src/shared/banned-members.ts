import { Array, Option } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedPath, packageImports, type PackageImports } from './module-imports.ts';
import { isQualifiedMember } from './qualified-member.ts';

/**
 * What a rule that bans members of imported modules reports: the qualified members (`Effect.runPromise`), the
 * diagnostic and its id, and the rule's description.
 */
interface BannedMembers {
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
 * Whether a reference names one of the members through an import of the package, under any local name.
 */
const isImportedMember = (imports: PackageImports, node: ESTree.Node, members: readonly string[]): boolean => {
  return Option.exists(importedPath(imports, node), (path) => {
    return Array.contains(members, path);
  });
};

/**
 * The rule's visitors: each import of a banned member by name, and each read of one.
 */
const bannedReads = (context: Context, { members, messageId }: BannedMembers) => {
  const imports = packageImports(context.sourceCode.ast, PACKAGE);

  return {
    ImportSpecifier: (node: ESTree.ImportSpecifier) => {
      if (!isImportedMember(imports, node.local, members)) {
        return;
      }

      context.report({
        messageId,
        node,
      });
    },
    MemberExpression: (node: ESTree.MemberExpression) => {
      if (!isQualifiedMember(node, members) && !isImportedMember(imports, node, members)) {
        return;
      }

      context.report({
        messageId,
        node,
      });
    },
  };
};

/**
 * A rule that reports every read of the given qualified members, called or passed as a value: written as
 * `Owner.member` with any owner of that name, read through a namespace import of the package under another name
 * (`import * as Fx from 'effect/Effect'` then `Fx.runPromise`, `import * as effect from 'effect'` then
 * `effect.Effect.runPromise`), or imported by name (`import { runPromise } from 'effect/Effect'`, reported at the
 * import).
 */
export const bannedMembersRule = (banned: BannedMembers) => {
  return defineRule({
    create: (context) => {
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
