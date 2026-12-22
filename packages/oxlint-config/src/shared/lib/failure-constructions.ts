import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import type { Definition, ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { calledDefinition } from './called-definition.ts';
import { FAILURES_SUFFIX, isFailureClass } from './failure-classes.ts';
import { alternativesOf, heldBy } from './held-values.ts';
import { isMemberNamed } from './member-name.ts';
import { containsNode, isNodeOfType, isRuntimeFunction, parentOfType } from './node-types.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, referencePath, type References } from './references.ts';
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
 * Whether an import reads a module of the package itself, by a relative path or a subpath (`#src/…`).
 */
const isOwnModule = (declaration: ESTree.Node): boolean => {
  return declaration.type === 'ImportDeclaration' && /^[#.]/u.test(declaration.source.value);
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
 * Whether a definition shows that what it defines is no failure class: another class of the module, a name of Effect
 * without `Error` in its path, or an import from a module of the package that is no module of failures. An import from
 * another package is not told.
 */
const definesNoFailure = (references: References, { name, node }: Definition): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('ClassDeclaration', Predicate.not(isFailureClass(references))),
    Match.discriminator('type')('ImportNamespaceSpecifier', 'ImportSpecifier', ({ parent }) => {
      return Option.match(referencePath(references, name), {
        onNone: () => {
          return isOwnModule(parent) && !isFailuresModule(parent);
        },
        onSome: Predicate.not(String.includes('Error')),
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the file shows that the owner of a call of `make` or of a `new` is no failure class, as `PubSub` of
 * `PubSub.make({ … })` ({@link definesNoFailure}).
 */
export const isShownNoFailure = (references: References, { callee }: Construction): boolean => {
  return pipe(
    Option.liftPredicate(callee, isNodeOfType('MemberExpression')),
    Option.match({
      onNone: Function.constant<ESTree.Node>(callee),
      onSome: ({ object }) => {
        return object;
      },
    }),
    Option.liftPredicate(isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.exists(({ defs }) => {
      return Array.some(defs, (definition) => {
        return definesNoFailure(references, definition);
      });
    }),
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
 * Whether only a field of what a call or a `new` gives is read, as in `Refused.make({ … }).message`, so nothing keeps
 * the object. A method that is called, such as `pipe`, may keep it.
 */
export const isReadForField = (node: Construction): boolean => {
  return pipe(
    parentOfType(node, 'MemberExpression'),
    Option.filter(({ object }) => {
      return object === node;
    }),
    Option.exists((member) => {
      const called = Option.map(parentOfType(member, 'CallExpression'), ({ callee }) => {
        return callee;
      });

      return !containsNode(called, member);
    }),
  );
};

/**
 * How many helpers of the file a call is followed through, which ends one that calls itself.
 */
const HELPER_LIMIT = 4;

/**
 * Whether a call or a `new` gives a failure: it builds one itself, or it calls a function of the file that builds one
 * each time, itself or through another. Such a function returns nothing, on either branch of a conditional, that is no
 * failure and holds none ({@link heldBy}): a field of one is not enough. The body of a generator runs later than its
 * call.
 */
export const givesFailure = (references: References, node: Construction, helpers = 0): boolean => {
  if (buildsFailure(references, node)) {
    return true;
  }

  if (node.type !== 'CallExpression' || helpers >= HELPER_LIMIT) {
    return false;
  }

  /**
   * Whether a value is a failure or holds one, each time where it is chosen by a condition.
   */
  const keepsFailure = (value: ESTree.Node): boolean => {
    return Array.every(alternativesOf(value), (alternative) => {
      if (isConstruction(alternative) && givesFailure(references, alternative, helpers + 1)) {
        return true;
      }

      return Array.some(heldBy(references, alternative), keepsFailure);
    });
  };

  return pipe(
    calledDefinition(references.sourceCode, node),
    Option.filter(isRuntimeFunction),
    Option.exists((definition) => {
      const returned = definition.generator ? [] : returnedExpressions(references.sourceCode, definition);

      if (Array.isReadonlyArrayEmpty(returned)) {
        return false;
      }

      return Array.every(returned, keepsFailure);
    }),
  );
};
