import { Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../member-name.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';

/**
 * Whether a node names the `fileSystem` service: `fileSystem`, or a member `<owner>.fileSystem`.
 */
export const isFileSystemService = (node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === 'fileSystem';
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isMemberNamed(member, 'fileSystem');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The method a node calls on the `fileSystem` service (`fileSystem.readDirectory`
 * of `fileSystem.readDirectory(f)`), none where it calls none.
 */
export const fileSystemCallee = (node: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression' || call.callee.type !== 'MemberExpression') {
    return Option.none();
  }

  return Option.filter(Option.some(call.callee), (callee) => {
    return isFileSystemService(callee.object);
  });
};
