import { Array, HashSet, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from './node-types.ts';
import { previousStep } from './pipe-calls.ts';
import { isReferenceTo, type References } from './references.ts';
import { type Keyed, staticKeyName } from './static-name.ts';
import { isStringLiteral } from './tagged-values.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The tags of failures that carry nothing to keep as a `cause`.
 */
const EMPTY_FAILURE_TAGS = HashSet.make('NoSuchElementError', 'TimeoutError');

/**
 * The constructors of an effect that fails with nothing to keep: a missing value (`NoSuchElementError`).
 */
const MISSING_VALUE_CONSTRUCTORS = ['Effect.fromNullishOr', 'Effect.fromOption'];

/**
 * Whether a property key names a failure that carries nothing, as `NoSuchElementError`.
 */
export const isEmptyFailureKey = ({ computed, key }: Keyed): boolean => {
  return Option.exists(
    staticKeyName({
      computed,
      key,
    }),
    (tag) => {
      return HashSet.has(EMPTY_FAILURE_TAGS, tag);
    },
  );
};

/**
 * Whether a node is the tag of a failure that carries nothing.
 */
const isEmptyFailureTag = (node: ESTree.Node | null): boolean => {
  if (Predicate.isNull(node) || !isStringLiteral(node)) {
    return false;
  }

  return HashSet.has(EMPTY_FAILURE_TAGS, node.value);
};

/**
 * Whether a call names only failures that carry nothing by tag, as `Effect.catchTag('NoSuchElementError', …)` and
 * `Effect.catchTag(['NoSuchElementError', 'TimeoutError'], …)`.
 */
export const catchesEmptyFailure = ({ arguments: passed }: ESTree.CallExpression): boolean => {
  return Array.some(passed, (argument) => {
    const unwrapped = unwrapSyntax<ESTree.Node>(argument);

    if (unwrapped.type !== 'ArrayExpression') {
      return isEmptyFailureTag(unwrapped);
    }

    if (Array.isReadonlyArrayEmpty(unwrapped.elements)) {
      return false;
    }

    return Array.every(unwrapped.elements, isEmptyFailureTag);
  });
};

/**
 * Whether a node is a call of a constructor of an effect that fails only when a value is missing.
 */
const isMissingValueEffect = (references: References, node: ESTree.Node): boolean => {
  return Option.exists(Option.liftPredicate(unwrapSyntax(node), isNodeOfType('CallExpression')), ({ callee }) => {
    return isReferenceTo(references, callee, MISSING_VALUE_CONSTRUCTORS);
  });
};

/**
 * Whether a pipe step makes an effect that fails only when a value is missing: a call of such a constructor, or the
 * constructor itself passed as the step (`option.pipe(Effect.fromOption, …)`).
 */
const isMissingValueStep = (references: References, node: ESTree.Node): boolean => {
  return isMissingValueEffect(references, node) || isReferenceTo(references, unwrapSyntax(node), MISSING_VALUE_CONSTRUCTORS);
};

/**
 * Whether a handler call maps the failure of such an effect directly: given it as its first argument (data-first), or
 * run as the pipe step right after the effect is made, whether the effect is piped
 * (`Effect.fromOption(option).pipe(…)`) or made by an earlier step (`option.pipe(Effect.fromOption, …)`,
 * `pipe(option, Effect.fromOption, …)`).
 */
export const mapsMissingValue = (references: References, call: ESTree.CallExpression): boolean => {
  const dataFirst = Option.exists(Array.head(call.arguments), (argument) => {
    return isMissingValueEffect(references, argument);
  });

  const piped = Option.exists(previousStep(references, call), (step) => {
    return isMissingValueStep(references, step);
  });

  return dataFirst || piped;
};
