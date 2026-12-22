import { Array, Function, Match, Option, pipe, type Predicate, String } from 'effect';
import type { Definition, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { calledDefinition } from './called-definition.ts';
import { holdsNode } from './child-nodes.ts';
import { FAILURES_SUFFIX, isFailureClass } from './failure-classes.ts';
import { enclosingBoundary } from './function-boundary.ts';
import { isMemberNamed } from './member-name.ts';
import { containsNode, isRuntimeFunction } from './node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { resolveVariable } from './scope.ts';

/**
 * The functions of `effect` that build a failure of the platform.
 */
const PLATFORM_FAILURES = ['PlatformError.badArgument', 'PlatformError.systemError'];

/**
 * The owner of the failure classes of `effect/cli`.
 */
const CLI_FAILURES = 'CliError.';

/**
 * A call or a `new`, which may build a failure.
 */
export type Construction = ESTree.CallExpression | ESTree.NewExpression;

/**
 * The references a file's failures are read through, which {@link givesFailure} takes.
 */
export const failureReferences = (sourceCode: SourceCode): References => {
  return packageAndGlobalReferences(sourceCode, 'effect', 'effect/cli');
};

/**
 * Whether an import reads a module of failures (`#src/shared/model/command-failures.ts`), the only ones that declare
 * them (`house/failure-module-name`).
 */
const isFailuresModule = (declaration: ESTree.Node): boolean => {
  return declaration.type === 'ImportDeclaration' && pipe(declaration.source.value, String.replace(/\.ts$/u, ''), String.endsWith(FAILURES_SUFFIX));
};

/**
 * Whether a definition is a failure class: one of the module itself, or an import from a module of failures.
 */
const definesFailure = (references: References, { node }: Definition): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ClassDeclaration', isFailureClass(references)),
    Match.discriminator('type')('ImportSpecifier', ({ parent }) => {
      return isFailuresModule(parent);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a node names a failure class. A schema of a module of failures (`ReasonSchema`) is none.
 */
const isFailureName = (references: References, node: ESTree.Node): boolean => {
  if (node.type !== 'Identifier' || pipe(node.name, String.endsWith('Schema'))) {
    return false;
  }

  return Option.exists(resolveVariable(references.sourceCode, node), ({ defs }) => {
    return Array.some(defs, (definition) => {
      return definesFailure(references, definition);
    });
  });
};

/**
 * Whether a node is a call or a `new`.
 */
export const isConstruction = (node: ESTree.Node): node is Construction => {
  return node.type === 'CallExpression' || node.type === 'NewExpression';
};

/**
 * Whether a call or a `new` builds a failure: `Failure.make(…)`, `new Failure(…)`, or one of Effect's own
 * (`PlatformError.systemError(…)`, `CliError.ShowHelp.make(…)`). A failure class of another package is not told from
 * any other class.
 */
const buildsFailure = (references: References, { callee, type }: Construction): boolean => {
  if (type !== 'CallExpression') {
    return isFailureName(references, callee);
  }

  if (isReferenceTo(references, callee, PLATFORM_FAILURES)) {
    return true;
  }

  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'make')) {
    return false;
  }

  return isFailureName(references, callee.object) || isReferenceStartingWith(references, callee, CLI_FAILURES);
};

/**
 * Whether a function builds a failure each time it is called: whatever it returns holds one that the call itself
 * builds, not a function nested in it. The body of a generator runs later than its call.
 */
const buildsFailureWhenCalled = (references: References, definition: ESTree.Node): boolean => {
  if (!isRuntimeFunction(definition) || definition.generator) {
    return false;
  }

  const returned = returnedExpressions(references.sourceCode, definition);

  /**
   * Whether a node is a failure the call of the function builds, not a function nested in it.
   */
  const isBuiltByCall: Predicate.Predicate<ESTree.Node> = (node) => {
    if (!isConstruction(node) || !buildsFailure(references, node)) {
      return false;
    }

    return containsNode(Option.some(definition), enclosingBoundary(node));
  };

  return (
    Array.isReadonlyArrayNonEmpty(returned) &&
    Array.every(returned, (value) => {
      return holdsNode(value, references.sourceCode.visitorKeys, isBuiltByCall);
    })
  );
};

/**
 * Whether a call or a `new` gives a failure: it builds one itself, or it calls a function of the file that does.
 */
export const givesFailure = (references: References, node: Construction): boolean => {
  if (buildsFailure(references, node)) {
    return true;
  }

  if (node.type !== 'CallExpression') {
    return false;
  }

  return Option.exists(calledDefinition(references.sourceCode, node), (definition) => {
    return buildsFailureWhenCalled(references, definition);
  });
};
