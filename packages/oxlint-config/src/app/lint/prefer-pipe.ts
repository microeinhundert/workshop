import { Array, Function, HashMap, HashSet, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { DUAL_THRESHOLDS, FIRST_ARGUMENTS, FUNCTION_ARGUMENTS, NUMBER_ARGUMENTS, STRING_ARGUMENTS, UNARY_STEPS } from '../../shared/lib/effect-helpers.ts';
import { HELPER_PACKAGES } from '../../shared/lib/effect-packages.ts';
import { isPipeCall } from '../../shared/lib/pipe-calls.ts';
import { isOwnedByLanguageService, isSubject, MAX_NESTING, nesting, pipeableCall } from '../../shared/lib/pipeable-nests.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * Whether the first argument of a call is a `pipe`, past any parentheses around it.
 */
const hasPipedSubject = (call: ESTree.CallExpression, references: References): boolean => {
  return Option.exists(Array.head(call.arguments), (argument) => {
    return Match.value(argument).pipe(
      Match.discriminator('type')('SpreadElement', Function.constFalse),
      Match.orElse((expression) => {
        const subject = unwrapParentheses(expression);

        return subject.type === 'CallExpression' && isPipeCall(references, subject);
      }),
    );
  });
};

/**
 * A helper called with a `pipe` as its subject, and the message that tells how to write it.
 */
interface PipedSubject {
  readonly helper: string;
  readonly messageId: 'pipedSubject' | 'pipedSubjectStep';
}

/**
 * Whether the argument at an index is a function written out on the spot, which a `dual` that checks
 * `typeof args[N] === "function"` takes as the data-first form.
 */
const isFunctionAt = (call: ESTree.CallExpression, index: number): boolean => {
  return Option.exists(Array.get(call.arguments, index), (argument) => {
    return argument.type === 'ArrowFunctionExpression' || argument.type === 'FunctionExpression';
  });
};

/**
 * Whether the argument at an index is a numeric literal, where the data-last form takes options.
 */
const isNumberAt = (call: ESTree.CallExpression, index: number): boolean => {
  return Option.exists(Array.get(call.arguments, index), (argument) => {
    return argument.type === 'Literal' && Predicate.isNumber(argument.value);
  });
};

/**
 * Whether the argument at an index is a string, a template literal or an array, where the data-last form takes a function
 * or options.
 */
const isStringAt = (call: ESTree.CallExpression, index: number): boolean => {
  return Option.exists(Array.get(call.arguments, index), (argument) => {
    return Match.value(argument).pipe(
      Match.discriminator('type')('Literal', ({ value }) => {
        return Predicate.isString(value);
      }),
      Match.discriminator('type')('TemplateLiteral', 'ArrayExpression', Function.constTrue),
      Match.orElse(Function.constFalse),
    );
  });
};

/**
 * A call of a helper of the tables, with the name the tables list the helper under.
 */
interface HelperCall {
  readonly call: ESTree.CallExpression;
  readonly helper: string;
}

/**
 * The predicate that holds when the table lists the helper with an index and the call proves the data-first form there.
 */
const provedAtListedIndex = (table: HashMap.HashMap<string, number>, proves: (call: ESTree.CallExpression, index: number) => boolean): Predicate.Predicate<HelperCall> => {
  return ({ call, helper }) => {
    return Option.exists(HashMap.get(table, helper), (index) => {
      return proves(call, index);
    });
  };
};

/**
 * Whether the call passes as many arguments as the `dual` of the helper asks for.
 */
const passesThreshold = provedAtListedIndex(DUAL_THRESHOLDS, ({ arguments: passed }, threshold) => {
  return Predicate.isTupleOfAtLeast(passed, threshold);
});

/**
 * Whether the call passes a function expression where the `dual` of the helper tells a function from options.
 */
const passesFunction = provedAtListedIndex(FUNCTION_ARGUMENTS, isFunctionAt);

/**
 * Whether the call passes a string, a template literal or an array where the data-first form has a tag or a span name.
 */
const passesString = provedAtListedIndex(STRING_ARGUMENTS, isStringAt);

/**
 * Whether the call passes a numeric literal where the data-first form has a count.
 */
const passesNumber = provedAtListedIndex(NUMBER_ARGUMENTS, isNumberAt);

/**
 * Whether the helper is one whose `dual` is told by its first argument alone.
 */
const isFirstArgumentHelper: Predicate.Predicate<HelperCall> = ({ helper }) => {
  return HashSet.has(FIRST_ARGUMENTS, helper);
};

/**
 * Whether the syntax proves the call data-first, by any of the proofs above.
 */
const isDataFirstCall: Predicate.Predicate<HelperCall> = pipe(passesThreshold, Predicate.or(passesFunction), Predicate.or(passesString), Predicate.or(passesNumber), Predicate.or(isFirstArgumentHelper));

/**
 * Whether a call of the helper is a data-first call the syntax proves, from the tables `npm run generate:effect-helpers`
 * reads out of the installed sources of Effect:
 *
 * - it passes more arguments than the widest data-last overload takes, or as many as the `dual` asks for;
 * - it passes a function expression at the index where the `dual` tells a function from the data-last options
 *   (`typeof args[1] === "function"`);
 * - it passes a string literal, a template literal or an array at the index where the data-first form of `Effect.catchTag`
 *   or `withSpan` has the tag or the span name, or a numeric literal where `replicateEffect` has its count: the data-last
 *   form takes a function or options there;
 * - the helper is one of `FIRST_ARGUMENTS` (`Effect.forkChild`, `catchTags`, `runMain`, …): its `dual` is told by the first
 *   argument, and the first argument of its data-last form is a kind of value the declarations show is no data (an options
 *   object, a literal) or one that the generator reviewed by hand (a record of handlers).
 *
 * A call that the count and the argument cannot tell apart (`Effect.zip(other.pipe(…), { concurrent: true })`, whose first
 * argument is the `that` of the data-last form) is left alone; so is a call of a helper that is no `dual` of Effect.
 */
const isDataFirst = (call: ESTree.CallExpression, helper: string): boolean => {
  return isDataFirstCall({
    call,
    helper,
  });
};

/**
 * What a program imports from each package whose helpers the tables list, with the prefix of that package in them.
 */
interface HelperImports {
  readonly prefix: string;
  readonly references: References;
}

/**
 * What a program imports of Effect.
 */
interface ProgramImports {
  /**
   * The helpers of each package the tables list.
   */
  readonly helpers: readonly HelperImports[];
  /**
   * The `pipe` function of `effect`.
   */
  readonly pipe: References;
}

/**
 * The name a callee has in the tables: its path below the Effect package it is imported from, with the prefix of that
 * package. The modules of `effect/unstable/*` read as the ones they were promoted to.
 */
const helperName = (helperImports: readonly HelperImports[], callee: ESTree.Node): Option.Option<string> => {
  return Array.findFirst(helperImports, ({ prefix, references }) => {
    return Option.map(referencePath(references, callee), (path) => {
      return pipe(prefix, String.concat(pipe(path, String.replace(/^unstable\./u, ''))));
    });
  });
};

/**
 * The helper a call takes a `pipe` as its subject of: a `dual` called with the data first, or a unary helper that is
 * itself a `pipe` step.
 */
const pipedSubjectOf = (call: ESTree.CallExpression, references: ProgramImports): Option.Option<PipedSubject> => {
  if (!hasPipedSubject(call, references.pipe)) {
    return Option.none();
  }

  return pipe(
    helperName(references.helpers, call.callee),
    Option.flatMap((helper): Option.Option<PipedSubject> => {
      if (HashSet.has(UNARY_STEPS, helper) && Predicate.isTupleOf(call.arguments, 1)) {
        return Option.some({
          helper,
          messageId: 'pipedSubjectStep',
        });
      }

      if (!isDataFirst(call, helper)) {
        return Option.none();
      }

      return Option.some({
        helper,
        messageId: 'pipedSubject',
      });
    }),
  );
};

/**
 * Reports a call that takes a `pipe` as its subject.
 */
const reportPipedSubject = (context: Context, node: ESTree.CallExpression, references: ProgramImports): void => {
  Option.match(pipedSubjectOf(node, references), {
    onNone: Function.constVoid,
    onSome: ({ helper, messageId }) => {
      if (isOwnedByLanguageService(node)) {
        return;
      }

      context.report({
        data: {
          helper,
        },
        messageId,
        node,
      });
    },
  });
};

/**
 * Rejects data-first calls of Effect modules nested more than two deep through their subjects, and, at any depth, a call
 * whose subject is a `pipe` (`Option.getOrElse(pipe(xs, Array.head), f)`, `String.trimEnd(pipe(…))`); a `pipe` lists the
 * steps in the order they run, so the call is one more step of it.
 *
 * `effecttsgo/missed-pipeable-opportunity` owns the nests it reports: two or more calls that take their subject alone
 * (`Effect.exit(Effect.scoped(task))`) over the values with a `pipe` method (`PIPE_VALUE_MODULES`). This rule reports
 * neither such a nest nor a call over a `pipe` inside one, and keeps what that rule leaves: a nest of data-first calls
 * that take more than the subject (`Effect.map(Effect.map(Effect.map(task, f), g), h)`), a nest with fewer than two
 * unary calls and a nest over arrays, strings or records. It reads the syntax tree only, so the innermost call that
 * takes an identifier counts as a unary step even when it builds a value (`Effect.succeed(count)`).
 */
export const preferPipe = defineRule({
  create: (context) => {
    const references: ProgramImports = {
      helpers: Array.map(HELPER_PACKAGES, ({ name, prefix }) => {
        return {
          prefix,
          references: packageReferences(context.sourceCode, name),
        };
      }),
      pipe: packageReferences(context.sourceCode, 'effect'),
    };

    return {
      CallExpression: (node) => {
        reportPipedSubject(context, node, references);

        if (Option.isNone(pipeableCall(node)) || isSubject(node)) {
          return;
        }

        const depth = nesting(node);

        if (depth <= MAX_NESTING || isOwnedByLanguageService(node)) {
          return;
        }

        context.report({
          data: {
            depth: `${depth}`,
          },
          messageId: 'nestedCalls',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a pipe for data-first Effect module calls nested more than two deep or wrapped around a pipe.',
    },
    messages: {
      nestedCalls: 'These {{depth}} data-first calls nest inside-out. Write them as `pipe(subject, Module.step(…), …)` in the order they run, or with a short `.pipe(…)` suffix for an Effect; inside `Effect.gen`, `yield*` an intermediate Effect instead.',
      pipedSubject: '`{{helper}}` takes a `pipe` as its subject. Make the call a step of that pipe: `pipe(…, {{helper}}(…))`, or `value.pipe(…, {{helper}}(…))` when the subject is a `.pipe`.',
      pipedSubjectStep: '`{{helper}}` takes a `pipe` as its subject. Make the helper the last step of that pipe: `pipe(…, {{helper}})`, or `value.pipe(…, {{helper}})` when the subject is a `.pipe`.',
    },
    type: 'suggestion',
  },
});
