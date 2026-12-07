import { Array, Function, Match, Option, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { containsNode } from './node-types.ts';
import { unwrapParentheses } from './typed-wrappers.ts';

/**
 * The Effect modules whose data-first calls read inside-out once nested: each one takes its subject first and has a
 * data-last form for `pipe`.
 */
const PIPEABLE_MODULES = ['Array', 'Chunk', 'Effect', 'HashMap', 'HashSet', 'Iterable', 'Number', 'Option', 'Record', 'Result', 'Stream', 'String', 'Struct'];

/**
 * The deepest nesting of such calls left as it is: `Option.getOrElse(Array.head(items), …)` still reads at a glance.
 */
export const MAX_NESTING = 2;

/**
 * The pipeable modules whose values have a `pipe` method. `effecttsgo/missed-pipeable-opportunity` reads a nest only over
 * such values: arrays, strings, records and numbers have none, so their nests stay with this rule.
 */
const PIPE_VALUE_MODULES = ['Chunk', 'Effect', 'HashMap', 'HashSet', 'Option', 'Result', 'Stream'];

/**
 * The constructors of those modules: helpers that build a value from plain data, so the call over an identifier
 * (`Effect.succeed(value)`, `Stream.fromIterable(values)`) is no step of a nest, as `effecttsgo/missed-pipeable-opportunity`
 * counts a call only over a value of the module itself, which the house rule cannot see without types. The names probed
 * against the real plugin (`MIXED_NESTS` of `tests/app/preset.missed-pipeable-opportunity.test.ts`) are `succeed` and
 * `fromIterable`, whose removal fails the probe; `some` and `fromOption` were probed and the plugin counts them (a nest over
 * `Option.some(value)` or `Effect.fromOption(option)` got a report of each rule), so they are no constructors here. The
 * other names are not probed: a name is added to this list only with a probe row, and one that is not probed is a guess.
 */
const CONSTRUCTORS = ['die', 'fail', 'failCause', 'failCauseSync', 'failSync', 'fromEffect', 'fromIterable', 'fromNullishOr', 'fromResult', 'make', 'none', 'of', 'promise', 'service', 'serviceOption', 'succeed', 'suspend', 'sync', 'try', 'tryPromise'];

/**
 * How many nested calls that take the subject alone `effecttsgo/missed-pipeable-opportunity` needs to report a nest: its
 * `pipeableMinArgCount`, left at the default of 2 (`Effect.exit(Effect.scoped(task))`). It does not count the calls that
 * take more than the subject (`Effect.map(task, f)`), which is why a nest of those is left to this rule.
 */
const OWNED_BY_LANGUAGE_SERVICE_STEPS = 2;

/**
 * A call of a member of one of the pipeable modules, as `Array.map(…)`.
 */
export const pipeableCall = (node: ESTree.Node | null): Option.Option<ESTree.CallExpression> => {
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
export const nesting = (call: ESTree.CallExpression): number => {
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
export const isSubject = (call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeableCall(holder(call)), (outer) => {
    return containsNode(subjectCall(outer), call);
  });
};

/**
 * Whether a call is one `effecttsgo/missed-pipeable-opportunity` counts: a call of a module of values with a `pipe`
 * method that takes the subject alone. The innermost call of a nest taking a literal, an object, an array or a function
 * builds its value (`Effect.succeed(1)`, `Option.some(1)`), and one that is a constructor (`CONSTRUCTORS`) builds it from an identifier too (`Effect.succeed(value)`): neither is a step.
 */
const isSingleArgumentStep = (call: ESTree.CallExpression): boolean => {
  if (!Predicate.isTupleOf(call.arguments, 1) || call.callee.type !== 'MemberExpression' || call.callee.object.type !== 'Identifier') {
    return false;
  }

  if (!Array.contains(PIPE_VALUE_MODULES, call.callee.object.name)) {
    return false;
  }

  if (Option.isSome(subjectCall(call))) {
    return true;
  }

  const isConstructor = Option.exists(memberName(call.callee), (name) => {
    return Array.contains(CONSTRUCTORS, name);
  });

  if (isConstructor) {
    return false;
  }

  return Match.value(call.arguments[0]).pipe(
    Match.discriminator('type')('Literal', 'TemplateLiteral', 'ObjectExpression', 'ArrayExpression', 'ArrowFunctionExpression', 'FunctionExpression', 'SpreadElement', Function.constFalse),
    Match.orElse(Function.constTrue),
  );
};

/**
 * One for a call that `effecttsgo/missed-pipeable-opportunity` counts, none for any other.
 */
const stepCount = (call: ESTree.CallExpression): number => {
  if (isSingleArgumentStep(call)) {
    return 1;
  }

  return 0;
};

/**
 * How many calls of a nest `effecttsgo/missed-pipeable-opportunity` counts, from the given call down through the subjects.
 */
const languageServiceSteps = (call: ESTree.CallExpression): number => {
  const own = stepCount(call);

  return Option.match(subjectCall(call), {
    onNone: Function.constant(own),
    onSome: (subject) => {
      return own + languageServiceSteps(subject);
    },
  });
};

/**
 * The outermost call of the nest a call belongs to.
 */
const nestRoot = (call: ESTree.CallExpression): ESTree.CallExpression => {
  const outer = holder(call);

  if (!isSubject(call) || outer?.type !== 'CallExpression') {
    return call;
  }

  return nestRoot(outer);
};

/**
 * Whether `effecttsgo/missed-pipeable-opportunity` reports the nest a call belongs to, so that rule alone does.
 */
export const isOwnedByLanguageService = (call: ESTree.CallExpression): boolean => {
  return languageServiceSteps(nestRoot(call)) >= OWNED_BY_LANGUAGE_SERVICE_STEPS;
};
