import { Array, pipe } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { type Construction, failureReferences, givesFailure, isConstruction } from '../../shared/lib/failure-constructions.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { ancestorsBelowProgram } from '../../shared/lib/node-ancestors.ts';
import type { References } from '../../shared/lib/references.ts';

/**
 * Whether a call or a `new` gives a failure of its own as the module loads: outside every function, and not inside
 * another failure, such as its `reason`, which that one is reported for.
 */
const givesSharedFailure = (references: References, node: Construction): boolean => {
  if (enclosingBoundary(node).type !== 'Program' || !givesFailure(references, node)) {
    return false;
  }

  return !pipe(
    ancestorsBelowProgram(node),
    Array.filter(isConstruction),
    Array.some((outer) => {
      return givesFailure(references, outer);
    }),
  );
};

/**
 * Bans a failure built as a module loads, in a constant or in an effect a constant holds
 * (`const refused = Effect.fail(Refused.make({ … }))`), also through functions of the module that are called there. Its
 * stack names the load of the module instead of the run that failed, and every run that fails with it shares the one
 * object. A helper of another module, one that fails only for some input, and one that names the failure before it
 * returns it are not followed.
 */
export const noModuleScopeFailure = defineRule({
  create: (context) => {
    const references = failureReferences(context.sourceCode);

    /**
     * Reports a call or a `new` that builds a shared failure.
     */
    const check = (node: Construction) => {
      if (givesSharedFailure(references, node)) {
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
        'This failure is built once, as the module loads: its stack names the load, not the run that failed, and every run that fails with it shares the one object. Build it per run: in the function that fails, in one the callers share (`const refusal = () => { return SomeFailure.make({ … }); }`), or for an effect a constant holds with `Effect.failSync(refusal)`.',
    },
    type: 'problem',
  },
});
