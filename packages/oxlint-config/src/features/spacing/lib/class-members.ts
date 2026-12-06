import { Function, Match } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { staysOnOneLine } from './blank-lines.ts';
import { hasLeadingComment } from './module-statements.ts';

/**
 * Whether a node is a member of a class body: a method, field, accessor, static block or index signature.
 */
const isClassMember = (member: ESTree.Node): boolean => {
  return member.parent?.type === 'ClassBody';
};

/**
 * Whether a class member runs code of its own: a method with a body or a static block. An overload signature and an
 * abstract method have none.
 */
const hasBody = (member: ESTree.Node): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('MethodDefinition', 'TSAbstractMethodDefinition', ({ value }) => {
      return value.type === 'FunctionExpression';
    }),
    Match.discriminator('type')('StaticBlock', Function.constTrue),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node spans more than one line, as written or once formatted, or has a leading comment of its own.
 */
const isMultilineOrDocumented = (member: ESTree.Node, sourceCode: SourceCode): boolean => {
  return !staysOnOneLine(member, sourceCode) || hasLeadingComment(member, sourceCode);
};

/**
 * Whether a class member stands apart from its neighbours: a method or static block, a member spanning more than one
 * line or a member with a leading comment of its own.
 */
const standsApart = (member: ESTree.Node, sourceCode: SourceCode): boolean => {
  return hasBody(member) || isMultilineOrDocumented(member, sourceCode);
};

/**
 * Class members that stand apart from their neighbours, with a blank line above and below.
 */
export const isSpacedMember = (member: ESTree.Node, sourceCode: SourceCode): boolean => {
  return isClassMember(member) && standsApart(member, sourceCode);
};

/**
 * Whether a node has no code of its own and is written on one line, where the formatter keeps it.
 */
const isSinglelineWithoutBody = (member: ESTree.Node, sourceCode: SourceCode): boolean => {
  return !hasBody(member) && staysOnOneLine(member, sourceCode);
};

/**
 * Class members without code of their own written on one line: fields, accessors, index signatures and abstract
 * methods, which may stay together as a group.
 */
export const isSinglelineField = (member: ESTree.Node, sourceCode: SourceCode): boolean => {
  return isClassMember(member) && isSinglelineWithoutBody(member, sourceCode);
};

/**
 * Single-line class fields without a leading comment of their own; a documented field starts a new group.
 */
export const isUndocumentedSinglelineField = (member: ESTree.Node, sourceCode: SourceCode): boolean => {
  return isSinglelineField(member, sourceCode) && !hasLeadingComment(member, sourceCode);
};

/**
 * Method overload signatures of a class: `parse(text: string): Value;` above the method that implements it.
 */
export const isMethodOverloadSignature = (member: ESTree.Node): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('MethodDefinition', 'TSAbstractMethodDefinition', ({ type, value }) => {
      return type === 'MethodDefinition' && value.type === 'TSEmptyBodyFunctionExpression';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Methods of a class, an overload signature or its implementation.
 */
export const isMethod = (member: ESTree.Node): boolean => {
  return member.type === 'MethodDefinition';
};
