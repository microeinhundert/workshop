import { Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Statically known name of an accessed member: `owner.name` or `owner['name']`, never a computed expression.
 */
export const memberName = (member: ESTree.MemberExpression): Option.Option<string> => {
  const { property } = member;

  if (!member.computed && property.type === 'Identifier') {
    return Option.some(property.name);
  }

  if (member.computed && property.type === 'Literal' && Predicate.isString(property.value)) {
    return Option.some(property.value);
  }

  return Option.none();
};

/**
 * Whether a member access statically names `name`, written as `owner.name` or `owner['name']`.
 */
export const isMemberNamed = (member: ESTree.MemberExpression, name: string): boolean => {
  return Option.contains(memberName(member), name);
};
