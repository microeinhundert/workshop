import { Array, Function, Match, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { isReferenceTo, packageReferences, type References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { staticKeyName } from './static-name.ts';

/**
 * The package whose `it` registers Effect tests.
 */
const VITEST = '@effect/vitest';

/**
 * What a rule needs to tell the `it` of `@effect/vitest` from any other object: the references of the file it lints,
 * resolved against the package.
 */
export type VitestReferences = References;

/**
 * The references of the file a rule lints, resolved against `@effect/vitest`.
 */
export const vitestReferences = (sourceCode: SourceCode): VitestReferences => {
  return packageReferences(sourceCode, VITEST);
};

/**
 * Whether an identifier is declared as a parameter of a function.
 */
const isParameter = (references: VitestReferences, identifier: ESTree.IdentifierReference): boolean => {
  return Option.exists(resolveVariable(references.sourceCode, identifier), (variable) => {
    return Array.some(variable.defs, (definition) => {
      return definition.type === 'Parameter';
    });
  });
};

/**
 * Whether a node is an identifier declared as a parameter of a function.
 */
const isParameterIdentifier = (references: VitestReferences, node: ESTree.Expression): boolean => {
  return node.type === 'Identifier' && isParameter(references, node);
};

/**
 * Whether a callee opens a `layer(…)` block of `@effect/vitest` when called with the block's layer: `layer`, or
 * `it.layer` on the imported `it` or on the `it` an enclosing block passes its body.
 */
export const isLayerOpener = (references: VitestReferences, opener: ESTree.Node): boolean => {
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
const isLayerBlock = (references: VitestReferences, callee: ESTree.Node): boolean => {
  return callee.type === 'CallExpression' && isLayerOpener(references, callee.callee);
};

/**
 * Whether a node is the call of a `layer(…)` block.
 */
const isLayerBlockCall = (references: VitestReferences, node: ESTree.Node | null | undefined): boolean => {
  return node?.type === 'CallExpression' && isLayerBlock(references, node.callee);
};

/**
 * Whether an identifier is a parameter of the body of a `layer(…)` block, which `@effect/vitest` passes its `it`:
 * `layer(TestLayer)('files', (nodeIt) => …)`.
 */
const isLayerParameter = (references: VitestReferences, identifier: ESTree.IdentifierReference): boolean => {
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
export const isVitestIt = (references: VitestReferences, node: ESTree.Expression): boolean => {
  if (isReferenceTo(references, node, ['it'])) {
    return true;
  }

  return node.type === 'Identifier' && isLayerParameter(references, node);
};

/**
 * Whether a node is the literal `true`.
 */
const isTrueLiteral = (node: ESTree.Node): boolean => {
  return node.type === 'Literal' && node.value === true;
};

/**
 * Whether an object member sets the option of the given name to `true`.
 */
const isTrueOption = (member: ESTree.ObjectPropertyKind, name: string): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.contains(staticKeyName(property), name) && isTrueLiteral(property.value);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a `layer(layer, options)` call passes the option of the given name as `true` in an object literal, such as
 * `{ buildPerTest: true }`.
 */
export const passesTrueOption = (opening: ESTree.CallExpression, name: string): boolean => {
  const options = opening.arguments[1];

  return (
    options?.type === 'ObjectExpression' &&
    Array.some(options.properties, (member) => {
      return isTrueOption(member, name);
    })
  );
};
