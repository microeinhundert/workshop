import { Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { staticKeyName } from './static-name.ts';

/**
 * Statically known name of an accessed member: `owner.name`, `owner['name']` or ``owner[`name`]``, never a computed
 * expression.
 */
export const memberName = (member: ESTree.MemberExpression): Option.Option<string> => {
  return staticKeyName({
    computed: member.computed,
    key: member.property,
  });
};

/**
 * Whether a member access statically names `name`, written as `owner.name`, `owner['name']` or ``owner[`name`]``.
 */
export const isMemberNamed = (member: ESTree.MemberExpression, name: string): boolean => {
  return Option.contains(memberName(member), name);
};
