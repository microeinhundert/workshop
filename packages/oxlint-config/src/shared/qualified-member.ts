import { Array, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';

/**
 * The qualified name of a member read from a plain identifier, as `Owner.name` for `Owner.name` and `Owner['name']`;
 * none for any other node, for a computed member and for a member of a longer chain (`a.b.c`).
 */
export const qualifiedMemberName = (node: ESTree.Node): Option.Option<string> => {
  if (node.type !== 'MemberExpression' || node.object.type !== 'Identifier') {
    return Option.none();
  }

  const owner = node.object.name;

  return Option.map(memberName(node), (name) => {
    return `${owner}.${name}`;
  });
};

/**
 * Whether a node reads one of the given qualified members.
 */
export const isQualifiedMember = (node: ESTree.Node, members: readonly string[]): boolean => {
  return Option.exists(qualifiedMemberName(node), (qualified) => {
    return Array.contains(members, qualified);
  });
};
