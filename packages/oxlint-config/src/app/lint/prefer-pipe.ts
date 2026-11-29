import { Array, Function, HashMap, HashSet, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { DUAL_THRESHOLDS, FIRST_ARGUMENTS, FUNCTION_ARGUMENTS, NUMBER_ARGUMENTS, STRING_ARGUMENTS, UNARY_STEPS } from '../../shared/lib/effect-helpers.ts';
import { HELPER_PACKAGES } from '../../shared/lib/effect-packages.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { unwrapParentheses } from '../../shared/lib/parentheses.ts';
import { isReferenceTo, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The Effect modules whose data-first calls read inside-out once nested: each one takes its subject first and has a
 * data-last form for `pipe`.
 */
const PIPEABLE_MODULES = ['Array', 'Chunk', 'Effect', 'HashMap', 'HashSet', 'Iterable', 'Number', 'Option', 'Record', 'Result', 'Stream', 'String', 'Struct'];

/**
 * The deepest nesting of such calls left as it is: `Option.getOrElse(Array.head(items), …)` still reads at a glance.
 */
const MAX_NESTING = 2;

/**
 * A call of a member of one of the pipeable modules, as `Array.map(…)`.
 */
const pipeableCall = (node: ESTree.Node | null): Option.Option<ESTree.CallExpression> => {
  if (node?.type !== 'CallExpression' || node.callee.type !== 'MemberExpression' || node.callee.object.type !== 'Identifier') {
    return Option.none();
  }

  if (!Array.contains(PIPEABLE_MODULES, node.callee.object.name) || Option.isNone(memberName(node.callee))) {
    return Option.none();
  }

  return Option.some(node);
};

/**
 * The pipeable call a call takes as its subject, its first argument.
 */
const subjectCall = (call: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  return Option.flatMap(Array.head(call.arguments), (argument) => {
    return Match.value(argument).pipe(
      Match.discriminator('type')('SpreadElement', Option.none<ESTree.CallExpression>),
      Match.orElse((expression) => {
        return pipeableCall(unwrapParentheses(expression));
      }),
    );
  });
};

/**
 * How many pipeable calls are nested through their subjects, the given call included.
 */
const nesting = (call: ESTree.CallExpression): number => {
  return Option.match(subjectCall(call), {
    onNone: Function.constant(1),
    onSome: (subject) => {
      return 1 + nesting(subject);
    },
  });
};

/**
 * The node that holds an expression, past any parentheses around it.
 */
const holder = (node: ESTree.Node): ESTree.Node | null => {
  return Match.value(node.parent).pipe(
    Match.when(
      {
        type: 'ParenthesizedExpression',
      },
      holder,
    ),
    Match.orElse((parent): ESTree.Node | null => {
      return parent;
    }),
  );
};

/**
 * Whether a call is the subject of an enclosing pipeable call, so the outermost call of the nest reports it.
 */
const isSubject = (call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeableCall(holder(call)), (outer) => {
    return Option.contains(subjectCall(outer), call);
  });
};

/**
 * The paths of Effect's `pipe` function: its `Function` member and the bare export.
 */
const PIPE_FUNCTIONS = ['Function.pipe', 'pipe'];

/**
 * Whether a callee is the `pipe` function of Effect, as `pipe`, `Function.pipe` or a local name of either.
 */
const isPipeFunction = (callee: ESTree.Node, references: References): boolean => {
  return isReferenceTo(references, callee, PIPE_FUNCTIONS);
};

/**
 * Whether an expression is a `pipe` call, written as `pipe(…)` of Effect or as the method `value.pipe(…)`.
 */
const isPipeCall = (expression: ESTree.Node, references: References): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return Match.value(callee).pipe(
        Match.discriminator('type')('MemberExpression', (member) => {
          return Option.contains(memberName(member), 'pipe');
        }),
        Match.orElse((function_) => {
          return isPipeFunction(function_, references);
        }),
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the first argument of a call is a `pipe`, past any parentheses around it.
 */
const hasPipedSubject = (call: ESTree.CallExpression, references: References): boolean => {
  return Option.exists(Array.head(call.arguments), (argument) => {
    return argument.type !== 'SpreadElement' && isPipeCall(unwrapParentheses(argument), references);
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
 * What a program imports of Effect: the `pipe` function of `effect`, and the helpers of each package the tables list.
 */
interface ProgramImports {
  readonly helpers: readonly HelperImports[];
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

        if (depth <= MAX_NESTING) {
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
