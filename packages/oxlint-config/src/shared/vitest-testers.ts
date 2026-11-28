import { Array, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { importedPath, packageImports, type PackageImports } from './module-imports.ts';
import { resolveVariable } from './scope.ts';

/**
 * The package whose `it` registers Effect tests.
 */
const VITEST = '@effect/vitest';

/**
 * What a rule needs to tell the `it` of `@effect/vitest` from any other object: the file's imports of the package and
 * its scopes.
 */
export interface VitestReferences {
  readonly imports: PackageImports;
  readonly sourceCode: SourceCode;
}

/**
 * The imports and scopes of the file a rule lints.
 */
export const vitestReferences = (sourceCode: SourceCode): VitestReferences => {
  return {
    imports: packageImports(sourceCode.ast, VITEST),
    sourceCode,
  };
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
  if (Option.contains(importedPath(references.imports, opener), 'layer')) {
    return true;
  }

  if (opener.type !== 'MemberExpression' || !Option.contains(memberName(opener), 'layer')) {
    return false;
  }

  const { object } = opener;

  return Option.contains(importedPath(references.imports, object), 'it') || isParameterIdentifier(references, object);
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
  if (Option.contains(importedPath(references.imports, node), 'it')) {
    return true;
  }

  return node.type === 'Identifier' && isLayerParameter(references, node);
};
