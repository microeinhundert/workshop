import { Array, Function, Match, Option, pipe, type Predicate } from 'effect';
import type { ESTree, SourceCode, Variable } from 'vite-plus/lint/plugins';

import { isIdentifierNamed } from './identifier-named.ts';
import { isMemberNamed } from './member-name.ts';
import type { IdentifierNode } from './node-types.ts';
import { globalReferences, isReferenceTo } from './references.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { constInitializer } from './variable-bindings.ts';

/**
 * How many `const` aliases an abort signal is followed through (`const stop = controller.signal`).
 */
const ALIAS_LIMIT = 3;

/**
 * The global functions that return an `AbortSignal`.
 */
const SIGNAL_BUILDERS = ['AbortSignal.abort', 'AbortSignal.any', 'AbortSignal.timeout'];

/**
 * Whether a binding is declared with the type `AbortSignal`, as a parameter or a variable.
 */
const isDeclaredAbortSignal = (variable: Variable): boolean => {
  return Array.some(variable.identifiers, ({ typeAnnotation }) => {
    return Option.exists(Option.fromNullishOr(typeAnnotation), ({ typeAnnotation: type }) => {
      return type.type === 'TSTypeReference' && isIdentifierNamed(type.typeName, 'AbortSignal');
    });
  });
};

/**
 * Whether a binding is an abort signal: declared as one, or a `const` initialized with one.
 */
const isSignalBinding = (variable: Variable, isSignalValue: Predicate.Predicate<ESTree.Expression>): boolean => {
  return isDeclaredAbortSignal(variable) || Option.exists(constInitializer(variable), isSignalValue);
};

/**
 * Whether an identifier is the parameter name `signal` or resolves to an abort signal.
 */
const isSignalIdentifier = (sourceCode: SourceCode, identifier: IdentifierNode, isSignalValue: Predicate.Predicate<ESTree.Expression>): boolean => {
  return (
    identifier.name === 'signal' ||
    Option.exists(resolveVariable(sourceCode, identifier), (variable) => {
      return isSignalBinding(variable, isSignalValue);
    })
  );
};

/**
 * Whether an expression is an abort signal, as the syntax tree shows it: a `signal` name or member (`signal`,
 * `controller.signal`, `request.signal`), a call of `AbortSignal.timeout`, `AbortSignal.any` or `AbortSignal.abort`, a
 * binding declared `AbortSignal`, or a `const` of any of these. A name that only ends in `Signal` is not one.
 */
export const isAbortSignal = (sourceCode: SourceCode, expression: ESTree.Node, depth = 0): boolean => {
  if (depth > ALIAS_LIMIT) {
    return false;
  }

  return Match.value(unwrapSyntax(expression)).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return isSignalIdentifier(sourceCode, identifier, (initializer) => {
        return isAbortSignal(sourceCode, initializer, depth + 1);
      });
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isMemberNamed(member, 'signal');
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return pipe(globalReferences(sourceCode), (references) => {
        return isReferenceTo(references, call.callee, SIGNAL_BUILDERS);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};
