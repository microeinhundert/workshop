import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { boundIdentifier } from './catch-handlers.ts';
import { isFunctionLike } from './local-definitions.ts';
import { isMemberNamed } from './member-name.ts';
import { isReferenceTo, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName, staticString } from './static-name.ts';
import { isSyntaxWrapper, unwrapSyntax } from './typed-wrappers.ts';

/**
 * Operators that compare two values for (in)equality.
 */
export const EQUALITY_OPERATORS = HashSet.make('!=', '!==', '==', '===');

/**
 * `Effect` error handlers that receive every failure, or every failure a predicate or filter admits, rather than one
 * tag.
 */
export const BROAD_EFFECT_CATCH_METHODS = ['Effect.catch', 'Effect.catchEager', 'Effect.catchFilter', 'Effect.catchIf'];

/**
 * The `Match` functions that take a pattern.
 */
const MATCH_PATTERN_FUNCTIONS = ['Match.not', 'Match.when', 'Match.whenAnd', 'Match.whenOr'];

/**
 * Whether a node is a string literal.
 */
export const isStringLiteral = (node: ESTree.Node | null | undefined): node is ESTree.StringLiteral => {
  return node?.type === 'Literal' && Predicate.isString(node.value);
};

/**
 * Whether a value spells a string statically, also inside parentheses and TypeScript wrappers: `'Ready'`,
 * `` `Ready` ``, `'Ready' as const`, `'Ready' satisfies Status`.
 */
export const isStaticStringValue = (node: ESTree.Node): boolean => {
  return Option.isSome(staticString(unwrapSyntax(node)));
};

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
 * The property of a destructuring pattern that binds an identifier, through its default (`{ key = fallback }`); none
 * for a binding that no property holds.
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
 * Whether a binding identifier is a destructured `_tag`: `const { _tag } = value`, `({ _tag: tag }) => …`, also with
 * a default.
 */
const isTagBinding = (binding: ESTree.Node): boolean => {
  return Option.exists(bindingProperty(binding), isTagPatternProperty);
};

/**
 * Whether an expression reads the `_tag` discriminator: as a member (`tagMemberOf`), or through a binding destructured
 * from `_tag`.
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
 * The operand an equality comparison tests against a static string (`'Ready'`, `` `Ready` ``, `'Ready' as const`), on
 * either side.
 */
export const comparedOperand = (node: ESTree.BinaryExpression): Option.Option<ESTree.Node> => {
  if (!HashSet.has(EQUALITY_OPERATORS, node.operator)) {
    return Option.none();
  }

  if (isStaticStringValue(node.right)) {
    return Option.some(node.left);
  }

  if (isStaticStringValue(node.left)) {
    return Option.some(node.right);
  }

  return Option.none();
};

/**
 * The `_tag` read that an equality comparison tests against a static string, on either side.
 */
export const tagMemberFromComparison = (node: ESTree.BinaryExpression): Option.Option<ESTree.MemberExpression> => {
  return Option.flatMap(comparedOperand(node), tagMemberOf);
};

/**
 * Whether a node calls one of the broad `Effect` catch handlers, such as `Effect.catch` or `Effect.catchIf`.
 */
const isBroadEffectCatchCall = (references: References, node: ESTree.Node | null): node is ESTree.CallExpression => {
  return node?.type === 'CallExpression' && isReferenceTo(references, node.callee, BROAD_EFFECT_CATCH_METHODS);
};

/**
 * Nearest function expression around a node; function declarations do not end the search.
 */
const enclosingFunctionExpression = (node: ESTree.Node): Option.Option<ESTree.ArrowFunctionExpression | ESTree.Function> => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return Option.none();
  }

  return Match.value(parent).pipe(
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (found) => {
      return Option.some<ESTree.ArrowFunctionExpression | ESTree.Function>(found);
    }),
    Match.orElse(enclosingFunctionExpression),
  );
};

/**
 * Whether a function is a handler passed to a broad `Effect` catch call.
 */
const isBroadEffectHandler = (references: References, handler: ESTree.ArrowFunctionExpression | ESTree.Function): boolean => {
  const call = handler.parent;

  return (
    isBroadEffectCatchCall(references, call) &&
    Array.some(call.arguments, (argument) => {
      return argument === handler;
    })
  );
};

/**
 * Whether an identifier is an argument of a broad `Effect` catch call.
 */
const isBroadCatchArgument = (references: References, identifier: ESTree.Node): boolean => {
  const call = identifier.parent;

  if (!isBroadEffectCatchCall(references, call)) {
    return false;
  }

  return Array.some(call.arguments, (argument) => {
    return argument === identifier;
  });
};

/**
 * Whether a function is bound to a name (a declaration, or the `const` it initialises) that some broad `Effect` catch
 * call takes as an argument, as `Effect.catchIf(isTimeout, …)`.
 */
const isNamedBroadEffectHandler = (references: References, handler: ESTree.Node): boolean => {
  const variable = Option.flatMap(boundIdentifier(handler), (identifier) => {
    return resolveVariable(references.sourceCode, identifier);
  });

  return Option.exists(variable, ({ references: uses }) => {
    return Array.some(uses, ({ identifier }) => {
      return isBroadCatchArgument(references, identifier);
    });
  });
};

/**
 * The functions around a node, innermost first, function declarations included.
 */
const enclosingFunctions = (node: ESTree.Node): readonly ESTree.Node[] => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return [];
  }

  if (isFunctionLike(parent)) {
    return [parent, ...enclosingFunctions(parent)];
  }

  return enclosingFunctions(parent);
};

/**
 * Whether a node sits in a handler passed to a broad `Effect` catch call, directly or in a callback nested inside it,
 * such as the `Effect.gen` body a handler returns.
 */
export const isInsideBroadEffectHandler = (references: References, node: ESTree.Node): boolean => {
  const inHandlerExpression = Option.exists(enclosingFunctionExpression(node), (handler) => {
    return isBroadEffectHandler(references, handler) || isInsideBroadEffectHandler(references, handler);
  });

  if (inHandlerExpression) {
    return true;
  }

  return Array.some(enclosingFunctions(node), (fn) => {
    return isNamedBroadEffectHandler(references, fn);
  });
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

/**
 * Whether a node is a Match pattern argument or a property value or element nested in one, also through parentheses and
 * TypeScript wrappers.
 */
const isPatternPart = (references: References, node: ESTree.Node): boolean => {
  const { parent } = node;

  if (Predicate.isNull(parent)) {
    return false;
  }

  if (isSyntaxWrapper(parent)) {
    return isPatternPart(references, parent);
  }

  return Match.value(parent).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      const isPatternArgument = Array.some(call.arguments, (argument) => {
        return argument === node;
      });

      return isPatternArgument && isReferenceTo(references, call.callee, MATCH_PATTERN_FUNCTIONS);
    }),
    Match.discriminator('type')('Property', (property) => {
      return property.value === node && isPatternPart(references, property.parent);
    }),
    Match.discriminator('type')('ArrayExpression', (array) => {
      return isPatternPart(references, array);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object literal is a pattern passed to `Match.when`, `Match.whenOr`, `Match.whenAnd` or `Match.not`, as
 * the argument itself or nested in it through object properties and tuple elements (`{ reason: { _tag: 'Timeout' } }`).
 */
export const isMatchPatternObject = (references: References, node: ESTree.ObjectExpression): boolean => {
  return isPatternPart(references, node);
};
