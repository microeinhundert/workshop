import { Array, Option, Predicate, String } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

/**
 * Whether a type is TypeScript's absorbing `unknown` top type or a union that contains it.
 */
export const containsUnknownType = (type: ESTree.TSType): boolean => {
  if (type.type === 'TSUnknownKeyword') {
    return true;
  }

  if (type.type === 'TSParenthesizedType') {
    return containsUnknownType(type.typeAnnotation);
  }

  return type.type === 'TSUnionType' && Array.some(type.types, containsUnknownType);
};

/**
 * Type annotation of a function parameter, read through parameter properties, rest elements and defaults.
 */
export const parameterTypeAnnotation = (parameter: ESTree.ParamPattern): Option.Option<ESTree.TSTypeAnnotation> => {
  if (parameter.type === 'TSParameterProperty') {
    return parameterTypeAnnotation(parameter.parameter);
  }

  if (parameter.type === 'RestElement') {
    return Option.orElse(Option.fromNullishOr(parameter.typeAnnotation), () => {
      return parameterTypeAnnotation(parameter.argument);
    });
  }

  if (parameter.type === 'AssignmentPattern') {
    return Option.orElse(Option.fromNullishOr(parameter.typeAnnotation), () => {
      return parameterTypeAnnotation(parameter.left);
    });
  }

  return Option.fromNullishOr(parameter.typeAnnotation);
};

/**
 * Parameter pattern that binds names directly, unwrapped from parameter properties, defaults and rest elements.
 */
type ParameterBinding = Exclude<ESTree.ParamPattern, ESTree.AssignmentPattern | ESTree.FormalParameterRest | ESTree.TSParameterProperty>;

/**
 * Binding pattern inside a parameter's property, default value or rest wrapper.
 */
const parameterBinding = (parameter: ESTree.ParamPattern): ParameterBinding => {
  if (parameter.type === 'TSParameterProperty') {
    return parameterBinding(parameter.parameter);
  }

  if (parameter.type === 'AssignmentPattern') {
    return parameterBinding(parameter.left);
  }

  if (parameter.type === 'RestElement') {
    return parameterBinding(parameter.argument);
  }

  return parameter;
};

/**
 * Local binding a function parameter declares, as written, without its type annotation or default value.
 */
export const parameterBindingName = (parameter: ESTree.ParamPattern, sourceCode: SourceCode): string => {
  const binding = parameterBinding(parameter);

  if (binding.type === 'Identifier') {
    return binding.name;
  }

  const sourceText = sourceCode.getText(binding);

  if (Predicate.isNullish(binding.typeAnnotation)) {
    return sourceText;
  }

  return String.trimEnd(String.slice(0, binding.typeAnnotation.start - binding.start)(sourceText));
};
