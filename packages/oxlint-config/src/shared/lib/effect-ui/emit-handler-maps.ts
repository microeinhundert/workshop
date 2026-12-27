import { Array, Function, Match, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { resolveVariable } from '../scope.ts';
import { staticKeyName } from '../static-name.ts';

/**
 * The type a map of event handlers satisfies: `View.Child.EmitHandlers<Events, Message>`.
 */
const EMIT_HANDLERS = 'EmitHandlers';

/**
 * The last segment of a type name: `EmitHandlers` of `View.Child.EmitHandlers`.
 */
const typeNameSegment = (name: ESTree.TSTypeName): Option.Option<string> => {
  return Match.value(name).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.discriminator('type')('TSQualifiedName', (qualified) => {
      return Option.some(qualified.right.name);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether a type refers to `EmitHandlers`, by its name or by the last segment of a qualified one.
 */
const namesEmitHandlers = (type: ESTree.TSType): boolean => {
  return type.type === 'TSTypeReference' && Option.contains(typeNameSegment(type.typeName), EMIT_HANDLERS);
};

/**
 * Whether a node is the value of an `onEmit` property: `{ onEmit: handlers }`.
 */
const isOnEmitValue = (node: ESTree.Node): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('Property', (property) => {
      return property.value === node && Option.contains(staticKeyName(property), 'onEmit');
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * A node and every parenthesis and TypeScript wrapper around it, innermost first.
 */
const wrappedForms = (node: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(node.parent).pipe(
    Match.withReturnType<readonly ESTree.Node[]>(),
    Match.discriminator('type')('ParenthesizedExpression', 'TSAsExpression', 'TSNonNullExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', (wrapper) => {
      return Array.prepend(wrappedForms(wrapper), node);
    }),
    Match.orElse(() => {
      return [node];
    }),
  );
};

/**
 * Whether a wrapper casts its expression to `EmitHandlers` or checks it against it: `as`, `satisfies` or `<T>x`.
 */
const isEmitHandlersWrapper = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('TSAsExpression', 'TSSatisfiesExpression', 'TSTypeAssertion', (wrapper) => {
      return namesEmitHandlers(wrapper.typeAnnotation);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a declared identifier is annotated with `EmitHandlers`: `const handlers: View.Child.EmitHandlers<…> = …`.
 */
const isAnnotatedEmitHandlers = (identifier: ESTree.BindingIdentifier): boolean => {
  return Option.exists(Option.fromNullishOr(identifier.typeAnnotation), (annotation) => {
    return namesEmitHandlers(annotation.typeAnnotation);
  });
};

/**
 * Whether the binding an identifier declares is read as the value of an `onEmit` property.
 */
const isReadAsOnEmit = (sourceCode: SourceCode, identifier: ESTree.BindingIdentifier): boolean => {
  return Option.exists(resolveVariable(sourceCode, identifier), ({ references }) => {
    return Array.some(references, (reference) => {
      return isOnEmitValue(reference.identifier);
    });
  });
};

/**
 * Whether a declaration binds an emit map: an identifier annotated with `EmitHandlers`, or one an `onEmit` property
 * reads.
 */
const isEmitBinding = (sourceCode: SourceCode, id: ESTree.BindingPattern): boolean => {
  return Match.value(id).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return isAnnotatedEmitHandlers(identifier) || isReadAsOnEmit(sourceCode, identifier);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node initializes a binding that holds an emit map.
 */
const initializesEmitBinding = (sourceCode: SourceCode, node: ESTree.Node): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('VariableDeclarator', ({ id, init }) => {
      return init === node && isEmitBinding(sourceCode, id);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object maps a child's events to the parent's messages: the value of an `onEmit` property, an object cast
 * to `EmitHandlers` or checked against it (`as`, `satisfies`, `<T>x`), or the initializer of a binding annotated with
 * `EmitHandlers` or read as an `onEmit` value (`const handlers = { … }` then `{ onEmit: handlers }`).
 */
export const isEmitMap = (sourceCode: SourceCode, node: ESTree.ObjectExpression): boolean => {
  const forms = wrappedForms(node);

  return (
    Array.some(forms, isEmitHandlersWrapper) ||
    Option.exists(Array.last(forms), (outer) => {
      return isOnEmitValue(outer) || initializesEmitBinding(sourceCode, outer);
    })
  );
};
