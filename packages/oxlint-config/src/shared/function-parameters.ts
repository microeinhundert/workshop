import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

/**
 * Whether a type is TypeScript's absorbing `unknown` top type or a union that contains it.
 */
export const containsUnknownType = (type: ESTree.TSType): boolean => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSUnknownKeyword', Function.constTrue),
    Match.discriminator('type')('TSParenthesizedType', (parenthesized) => {
      return containsUnknownType(parenthesized.typeAnnotation);
    }),
    Match.discriminator('type')('TSUnionType', (union) => {
      return Array.some(union.types, containsUnknownType);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Type annotation of a function parameter, read through parameter properties, rest elements and defaults.
 */
export const parameterTypeAnnotation = (parameter: ESTree.ParamPattern): Option.Option<ESTree.TSTypeAnnotation> => {
  return Match.value(parameter).pipe(
    Match.discriminator('type')('TSParameterProperty', (property) => {
      return parameterTypeAnnotation(property.parameter);
    }),
    Match.discriminator('type')('RestElement', (rest) => {
      return Option.orElse(Option.fromNullishOr(rest.typeAnnotation), () => {
        return parameterTypeAnnotation(rest.argument);
      });
    }),
    Match.discriminator('type')('AssignmentPattern', (assignment) => {
      return Option.orElse(Option.fromNullishOr(assignment.typeAnnotation), () => {
        return parameterTypeAnnotation(assignment.left);
      });
    }),
    Match.orElse((binding) => {
      return Option.fromNullishOr(binding.typeAnnotation);
    }),
  );
};

/**
 * Parameter pattern that binds names directly, unwrapped from parameter properties, defaults and rest elements.
 */
type ParameterBinding = Exclude<ESTree.ParamPattern, ESTree.AssignmentPattern | ESTree.FormalParameterRest | ESTree.TSParameterProperty>;

/**
 * Binding pattern inside a parameter's property, default value or rest wrapper.
 */
const parameterBinding = (parameter: ESTree.ParamPattern): ParameterBinding => {
  return Match.value(parameter).pipe(
    Match.discriminator('type')('TSParameterProperty', (property) => {
      return parameterBinding(property.parameter);
    }),
    Match.discriminator('type')('AssignmentPattern', (assignment) => {
      return parameterBinding(assignment.left);
    }),
    Match.discriminator('type')('RestElement', (rest) => {
      return parameterBinding(rest.argument);
    }),
    Match.orElse((binding) => {
      return binding;
    }),
  );
};

/**
 * Source text of a parameter binding as written, without its type annotation.
 */
const bindingText = (binding: ParameterBinding, sourceCode: SourceCode): string => {
  const sourceText = sourceCode.getText(binding);

  if (Predicate.isNullish(binding.typeAnnotation)) {
    return sourceText;
  }

  return String.trimEnd(pipe(sourceText, String.slice(0, binding.typeAnnotation.start - binding.start)));
};

/**
 * Local binding a function parameter declares, as written, without its type annotation or default value.
 */
export const parameterBindingName = (parameter: ESTree.ParamPattern, sourceCode: SourceCode): string => {
  return Match.value(parameterBinding(parameter)).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return identifier.name;
    }),
    Match.orElse((binding) => {
      return bindingText(binding, sourceCode);
    }),
  );
};
