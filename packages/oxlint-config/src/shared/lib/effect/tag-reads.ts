import { Array, Function, Match, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { comparedOperand } from '../equality-comparisons.ts';
import { isMemberNamed } from '../member-name.ts';
import { isReferenceTo, type References } from '../references.ts';
import { resolveVariable } from '../scope.ts';
import { staticKeyName } from '../static-name.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';

/**
 * Whether a node reads the `_tag` discriminator, as `value._tag` or `value['_tag']`.
 */
const isTagMember = (node: ESTree.Node): node is ESTree.MemberExpression => {
  return node.type === 'MemberExpression' && isMemberNamed(node, '_tag');
};

/**
 * The `_tag` read an expression makes, as `value._tag`, `value['_tag']` or `value?._tag`, also in parentheses and
 * TypeScript wrappers (`(value as Tagged)._tag` reads through `as`, `value._tag!` around it).
 */
export const tagMemberOf = (node: ESTree.Node): Option.Option<ESTree.MemberExpression> => {
  return Option.liftPredicate(unwrapSyntax(node), isTagMember);
};

/**
 * The property of a destructuring pattern that binds an identifier, through its
 * default (`{ key = fallback }`); none for a binding that no property holds.
 */
const bindingProperty = (binding: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.map(Option.fromNullishOr(binding.parent), (parent) => {
    return Match.value(parent).pipe(
      Match.withReturnType<ESTree.Node>(),
      Match.discriminator('type')('AssignmentPattern', (assignment) => {
        return assignment.parent;
      }),
      Match.orElse((holder) => {
        return holder;
      }),
    );
  });
};

/**
 * Whether a node is the `_tag` property of a destructuring pattern.
 */
const isTagPatternProperty = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Property', (property) => {
      return property.parent.type === 'ObjectPattern' && Option.contains(staticKeyName(property), '_tag');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a binding identifier is a destructured `_tag`:
 * `const { _tag } = value`, `({ _tag: tag }) => …`, also with a default.
 */
const isTagBinding = (binding: ESTree.Node): boolean => {
  return Option.exists(bindingProperty(binding), isTagPatternProperty);
};

/**
 * Whether an expression reads the `_tag` discriminator: as a member
 * (`tagMemberOf`), or through a binding destructured from `_tag`.
 */
export const isTagRead = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  const read = unwrapSyntax(node);

  if (isTagMember(read)) {
    return true;
  }

  return Match.value(read).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(resolveVariable(sourceCode, identifier), (variable) => {
        return Array.some(variable.defs, (definition) => {
          return isTagBinding(definition.name);
        });
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The `_tag` read that an equality comparison tests against a static string, on either side.
 */
export const tagMemberFromComparison = (node: ESTree.BinaryExpression): Option.Option<ESTree.MemberExpression> => {
  return Option.flatMap(comparedOperand(node), tagMemberOf);
};

/**
 * Whether a call reads the tag of a nested `reason` through `Predicate.isTagged(error.reason, …)`.
 */
export const isReasonTaggedCall = (references: References, node: ESTree.CallExpression): boolean => {
  if (!isReferenceTo(references, node.callee, ['Predicate.isTagged'])) {
    return false;
  }

  return Option.exists(Array.head(node.arguments), (subject) => {
    const member = unwrapSyntax(subject);

    return member.type === 'MemberExpression' && isMemberNamed(member, 'reason');
  });
};

/**
 * Whether a `_tag` read belongs to a nested `reason`, as in `error.reason._tag`.
 */
export const isReasonTagMember = (node: ESTree.MemberExpression): boolean => {
  return node.object.type === 'MemberExpression' && isMemberNamed(node.object, 'reason');
};
