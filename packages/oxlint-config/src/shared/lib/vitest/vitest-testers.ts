import { Array, Match, Option, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from '../member-name.ts';
import { isReferenceTo, packageReferences, type References } from '../references.ts';
import { resolveVariable } from '../scope.ts';
import { staticKeyName } from '../static-name.ts';

/**
 * The package whose `it` registers Effect tests.
 */
const VITEST = '@effect/vitest';

/**
 * The references of the file a rule lints, resolved against `@effect/vitest`.
 */
export const vitestReferences = (sourceCode: SourceCode): References => {
  return packageReferences(sourceCode, VITEST);
};

/**
 * Whether an identifier is declared as a parameter of a function.
 */
const isParameter = (references: References, identifier: ESTree.IdentifierReference): boolean => {
  return Option.exists(resolveVariable(references.sourceCode, identifier), (variable) => {
    return Array.some(variable.defs, (definition) => {
      return definition.type === 'Parameter';
    });
  });
};

/**
 * Whether a node is an identifier declared as a parameter of a function.
 */
const isParameterIdentifier = (references: References, node: ESTree.Expression): node is ESTree.IdentifierReference => {
  return node.type === 'Identifier' && isParameter(references, node);
};

/**
 * Whether a callee opens a `layer(…)` block of `@effect/vitest` when called with the block's layer: `layer`, or
 * `it.layer` on the imported `it` or on the `it` an enclosing block passes its body.
 */
export const isLayerOpener = (references: References, opener: ESTree.Node): boolean => {
  if (isReferenceTo(references, opener, ['layer'])) {
    return true;
  }

  if (opener.type !== 'MemberExpression' || !Option.contains(memberName(opener), 'layer')) {
    return false;
  }

  const { object } = opener;

  return isReferenceTo(references, object, ['it']) || isParameterIdentifier(references, object);
};

/**
 * Whether a callee is a `layer(…)` block of `@effect/vitest` called with its layer, whose result takes the block's
 * name and body: `layer(TestLayer)` of `layer(TestLayer)('files', (nodeIt) => …)`.
 */
const isLayerBlock = (references: References, callee: ESTree.Node): callee is ESTree.CallExpression => {
  return callee.type === 'CallExpression' && isLayerOpener(references, callee.callee);
};

/**
 * Whether a node is the call of a `layer(…)` block.
 */
const isLayerBlockCall = (references: References, node: ESTree.Node | null | undefined): node is ESTree.CallExpression => {
  return node?.type === 'CallExpression' && isLayerBlock(references, node.callee);
};

/**
 * Whether an identifier is a parameter of the body of a `layer(…)` block, which
 * `@effect/vitest` passes its `it`: `layer(TestLayer)('files', (nodeIt) => …)`.
 */
const isLayerParameter = (references: References, identifier: ESTree.IdentifierReference): boolean => {
  return Option.exists(resolveVariable(references.sourceCode, identifier), (variable) => {
    return Array.some(variable.defs, (definition) => {
      const { node } = definition;

      return definition.type === 'Parameter' && isLayerBlockCall(references, node.parent);
    });
  });
};

/**
 * Whether a node is the `it` of `@effect/vitest`: imported by name under any local name, read from a namespace import
 * of the package (`Vitest.it`), or passed to the body of a `layer(…)` block.
 */
export const isVitestIt = (references: References, node: ESTree.Expression): boolean => {
  if (isReferenceTo(references, node, ['it'])) {
    return true;
  }

  return node.type === 'Identifier' && isLayerParameter(references, node);
};

/**
 * The value of a boolean literal, none for any other node.
 */
const booleanLiteral = (node: ESTree.Node): Option.Option<boolean> => {
  if (node.type !== 'Literal') {
    return Option.none();
  }

  return Option.liftPredicate(node.value, Predicate.isBoolean);
};

/**
 * The boolean literal an object member gives the option of the given name, none for any other member.
 */
const booleanOption = (member: ESTree.ObjectPropertyKind, name: string): Option.Option<boolean> => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.filter(Option.some(property), (candidate) => {
        return Option.contains(staticKeyName(candidate), name);
      }).pipe(
        Option.flatMap((candidate) => {
          return booleanLiteral(candidate.value);
        }),
      );
    }),
    Match.orElse(Option.none<boolean>),
  );
};

/**
 * The boolean literal an object literal gives the option of the given name (`{ concurrent: false }` gives `false`);
 * none for a node that is no object literal and for an option it leaves out or sets to anything but a literal.
 */
export const passedBooleanOption = (options: ESTree.Node | undefined, name: string): Option.Option<boolean> => {
  if (options?.type !== 'ObjectExpression') {
    return Option.none();
  }

  return Array.findFirst(options.properties, (member) => {
    return booleanOption(member, name);
  });
};

/**
 * Whether a `layer(layer, options)` call passes the option of the given
 * name as `true` in an object literal, such as `{ buildPerTest: true }`.
 */
export const passesTrueOption = (opening: ESTree.CallExpression, name: string): boolean => {
  return Option.contains(passedBooleanOption(opening.arguments[1], name), true);
};
