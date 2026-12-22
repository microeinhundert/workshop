import { Array, Function, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type Definition, type ESTree } from 'vite-plus/lint/plugins';

import { FAILURES_SUFFIX, isFailureClass } from '../../shared/lib/failure-classes.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import { isReferenceStartingWith, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';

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
type Construction = ESTree.CallExpression | ESTree.NewExpression;

/**
 * What a rule run reads names through.
 */
interface Names {
  readonly context: Context;
  readonly references: References;
}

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
const isFailureName = ({ context, references }: Names, node: ESTree.Node): boolean => {
  if (node.type !== 'Identifier' || pipe(node.name, String.endsWith('Schema'))) {
    return false;
  }

  return Option.exists(resolveVariable(context.sourceCode, node), ({ defs }) => {
    return Array.some(defs, (definition) => {
      return definesFailure(references, definition);
    });
  });
};

/**
 * Whether a call or a `new` builds a failure: `Failure.make(…)`, `new Failure(…)`, or one of Effect's own.
 */
const buildsFailure = (names: Names, { callee, type }: Construction): boolean => {
  if (type !== 'CallExpression') {
    return isFailureName(names, callee);
  }

  if (isReferenceTo(names.references, callee, PLATFORM_FAILURES)) {
    return true;
  }

  if (callee.type !== 'MemberExpression' || !isMemberNamed(callee, 'make')) {
    return false;
  }

  return isFailureName(names, callee.object) || isReferenceStartingWith(names.references, callee, CLI_FAILURES);
};

/**
 * Whether a node is a call or a `new`.
 */
const isConstruction = (node: ESTree.Node): node is Construction => {
  return node.type === 'CallExpression' || node.type === 'NewExpression';
};

/**
 * Whether a call or a `new` builds a failure of its own as the module loads: outside every function, and not inside
 * another failure, such as its `reason`, which that one is reported for.
 */
const buildsSharedFailure = (names: Names, node: Construction): boolean => {
  if (enclosingBoundary(node).type !== 'Program' || !buildsFailure(names, node)) {
    return false;
  }

  return !pipe(
    ancestorsBelowProgram(node),
    Array.filter(isConstruction),
    Array.some((outer) => {
      return buildsFailure(names, outer);
    }),
  );
};

/**
 * Bans a failure built as a module loads, in a constant or in an effect a constant holds
 * (`const refused = Effect.fail(Refused.make({ … }))`). Every run that fails with it shares the one object, by which
 * Effect keeps the annotations of a cause, so a later failure carries an earlier one's.
 */
export const noModuleScopeFailure = defineRule({
  create: (context) => {
    const names: Names = {
      context,
      references: packageAndGlobalReferences(context.sourceCode, 'effect', 'effect/cli'),
    };

    /**
     * Reports a call or a `new` that builds a shared failure.
     */
    const check = (node: Construction) => {
      if (buildsSharedFailure(names, node)) {
        context.report({
          messageId: 'sharedFailure',
          node,
        });
      }
    };

    return {
      CallExpression: check,
      NewExpression: check,
    };
  },
  meta: {
    docs: {
      description: 'Disallow a failure built once at module scope, whose one object every run that fails with it shares.',
    },
    messages: {
      sharedFailure:
        'This failure is built once, as the module loads, so every run that fails with it shares one object. Effect keeps the annotations of a cause by its error, so a later failure carries the annotations of an earlier one, and its stack names the load. Build it per run: in the function that fails, in one the callers share (`const refusal = () => { return SomeFailure.make({ … }); }`), or for an effect a constant holds with `Effect.failSync(refusal)`.',
    },
    type: 'problem',
  },
});
