import { Array, Function, HashMap, HashSet, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { DUAL_THRESHOLDS, FIRST_ARGUMENTS, UNARY_STEPS } from '../../shared/lib/effect/effect-helpers.ts';
import { HELPER_PACKAGES } from '../../shared/lib/effect/effect-packages.ts';
import { isPipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { memberName } from '../../shared/lib/member-name.ts';
import { packageReferences, referencePath, type References } from '../../shared/lib/references.ts';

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
 * The pipeable modules whose values have a `pipe` method, so a nest of their steps reads as `subject.pipe(…)`: arrays,
 * strings, records and numbers have none, so their nests are reported by depth alone.
 */
const PIPE_VALUE_MODULES = ['Chunk', 'Effect', 'HashMap', 'HashSet', 'Option', 'Result', 'Stream'];

/**
 * The unary helpers that build a value from a plain argument or a thunk (`Effect.sync(f)`, `Effect.sleep(duration)`)
 * rather than step a subject, so they are no steps; so is every `from…` and `make…` constructor
 * (`CONSTRUCTOR_PREFIXES`).
 */
const CONSTRUCTORS = ['failCause', 'failCauseSync', 'failSync', 'service', 'serviceOption', 'sleep', 'suspend', 'sync', 'tick'];

/**
 * The prefixes of the constructors that build a value from a plain argument: `Option.fromUndefinedOr(value)`,
 * `Chunk.fromIterable(items)`, `Effect.fromOption(maybe)`.
 */
const CONSTRUCTOR_PREFIXES = ['from', 'make'];

/**
 * The argument types of a call that build their value on the spot, so a call over one is no step of a nest.
 */
const LITERAL_ARGUMENTS = ['ArrayExpression', 'ArrowFunctionExpression', 'FunctionExpression', 'Literal', 'ObjectExpression', 'SpreadElement', 'TemplateLiteral'];

/**
 * The steps that make a nest read inside-out already at two calls: `Effect.exit(Effect.scoped(task))`.
 */
const MIN_NEST_STEPS = 2;

/**
 * A member of a module a call is made on, as `Array` and `map` of `Array.map(…)`.
 */
interface CalledMember {
  readonly member: string;
  readonly module: string;
}

/**
 * The member of a module a call is made on, when it is written `Module.member(…)`.
 */
const calledMember = (call: ESTree.CallExpression): Option.Option<CalledMember> => {
  const { callee } = call;

  if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier') {
    return Option.none();
  }

  const module = callee.object.name;

  return Option.map(memberName(callee), (member) => {
    return {
      member,
      module,
    };
  });
};

/**
 * A call of a member of one of the pipeable modules, as `Array.map(…)`.
 */
const pipeableCall = (node: ESTree.Node | null): Option.Option<ESTree.CallExpression> => {
  if (node?.type !== 'CallExpression') {
    return Option.none();
  }

  return Option.filter(Option.some(node), (call) => {
    return Option.exists(calledMember(call), ({ module }) => {
      return Array.contains(PIPEABLE_MODULES, module);
    });
  });
};

/**
 * The pipeable call a call takes as its subject, its first argument.
 */
const subjectCall = (call: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  return Option.flatMap(Array.head(call.arguments), (argument) => {
    return pipeableCall(argument);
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
 * Whether a call is the subject of an enclosing pipeable call, so the outermost call of the nest reports it.
 */
const isSubject = (call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeableCall(call.parent), (outer) => {
    return Option.exists(subjectCall(outer), (subject) => {
      return subject === call;
    });
  });
};

/**
 * Whether a helper builds a value rather than step a subject (`CONSTRUCTORS`, `CONSTRUCTOR_PREFIXES`).
 */
const isConstructor = (member: string): boolean => {
  return (
    Array.contains(CONSTRUCTORS, member) ||
    Array.some(CONSTRUCTOR_PREFIXES, (prefix) => {
      return pipe(member, String.startsWith(prefix));
    })
  );
};

/**
 * Whether a call is a step of a nest: a unary helper (`UNARY_STEPS`) of a module of values with a `pipe` method,
 * called with its subject alone, other than a constructor (`isConstructor`). A data-last call (`Effect.andThen(next)`)
 * is no step, and the innermost call of a nest over a literal, an object, an array or a function is none either.
 */
const isSingleArgumentStep = (call: ESTree.CallExpression): boolean => {
  const called = calledMember(call);
  const argument = Array.head(call.arguments);

  if (Option.isNone(called) || Option.isNone(argument) || !Array.contains(PIPE_VALUE_MODULES, called.value.module) || !Predicate.isTupleOf(call.arguments, 1)) {
    return false;
  }

  if (!HashSet.has(UNARY_STEPS, `${called.value.module}.${called.value.member}`) || isConstructor(called.value.member)) {
    return false;
  }

  if (Option.isSome(subjectCall(call))) {
    return true;
  }

  return !Array.contains(LITERAL_ARGUMENTS, argument.value.type);
};

/**
 * The calls of a nest, from the given call down through the subjects.
 */
const nestCalls = (call: ESTree.CallExpression): readonly ESTree.CallExpression[] => {
  return Option.match(subjectCall(call), {
    onNone: Function.constant([call]),
    onSome: (subject) => {
      return [call, ...nestCalls(subject)];
    },
  });
};

/**
 * The outermost call of the nest a call belongs to.
 */
const nestRoot = (call: ESTree.CallExpression): ESTree.CallExpression => {
  if (!isSubject(call) || call.parent?.type !== 'CallExpression') {
    return call;
  }

  return nestRoot(call.parent);
};

/**
 * Whether the nest a call belongs to holds two or more steps, so its root reports the whole nest.
 */
const isStepNest = (call: ESTree.CallExpression): boolean => {
  return Array.filter(nestCalls(nestRoot(call)), isSingleArgumentStep).length >= MIN_NEST_STEPS;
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
 * A helper called with a `pipe` as its subject, and the message that tells how to write it.
 */
interface PipedSubject {
  readonly helper: string;
  readonly messageId: 'pipedSubject' | 'pipedSubjectStep';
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
 * Whether a call of a helper is data-first by the tables `npm run generate:effect-helpers` reads out of the installed
 * sources of Effect: it passes as many arguments as the `dual` asks for, or the helper is told by its first argument
 * alone. A call the count cannot tell apart (`Effect.zip(other.pipe(…), { concurrent: true })`) is left alone.
 */
const isDataFirst = (call: ESTree.CallExpression, helper: string): boolean => {
  const passesThreshold = Option.exists(HashMap.get(DUAL_THRESHOLDS, helper), (threshold) => {
    return Predicate.isTupleOfAtLeast(call.arguments, threshold);
  });

  return passesThreshold || HashSet.has(FIRST_ARGUMENTS, helper);
};

/**
 * Whether the first argument of a call is a `pipe`.
 */
const hasPipedSubject = (call: ESTree.CallExpression, references: References): boolean => {
  return Option.exists(Array.head(call.arguments), (argument) => {
    return argument.type === 'CallExpression' && isPipeCall(references, argument);
  });
};

/**
 * The helper a call takes a `pipe` as its subject of: a `dual` called with the data first, or a unary helper that is
 * itself a `pipe` step.
 */
const pipedSubjectOf = (call: ESTree.CallExpression, imports: ProgramImports): Option.Option<PipedSubject> => {
  if (!hasPipedSubject(call, imports.pipe)) {
    return Option.none();
  }

  return Option.flatMap(helperName(imports.helpers, call.callee), (helper): Option.Option<PipedSubject> => {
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
  });
};

/**
 * Reports a call that takes a `pipe` as its subject, unless it belongs to a nest of steps, which is reported as one.
 */
const reportPipedSubject = (context: Context, node: ESTree.CallExpression, imports: ProgramImports): void => {
  const piped = pipedSubjectOf(node, imports);

  if (Option.isNone(piped) || isStepNest(node)) {
    return;
  }

  context.report({
    data: {
      helper: piped.value.helper,
    },
    messageId: piped.value.messageId,
    node,
  });
};

/**
 * Reports the outermost call of a nest of data-first calls deeper than two, or of a nest of two or more steps.
 */
const reportNesting = (context: Context, node: ESTree.CallExpression): void => {
  if (Option.isNone(pipeableCall(node)) || isSubject(node)) {
    return;
  }

  const depth = nesting(node);

  if (depth > MAX_NESTING) {
    context.report({
      data: {
        depth: `${depth}`,
      },
      messageId: 'nestedCalls',
      node,
    });

    return;
  }

  if (isStepNest(node)) {
    context.report({
      messageId: 'nestedSteps',
      node,
    });
  }
};

/**
 * Rejects data-first calls of Effect modules nested more than two deep through their subjects, two or more nested
 * steps that each take their subject alone (`Effect.exit(Effect.scoped(task))`) over the values with a `pipe` method
 * (`PIPE_VALUE_MODULES`), and, at any depth, a call whose subject is a `pipe` (`Option.getOrElse(pipe(xs, Array.head),
 * f)`, `String.trimEnd(pipe(…))`); a `pipe` lists the steps in the order they run, so the call is one more step of it.
 * A nest is reported once, at its outermost call, and a call over a `pipe` inside a nest of steps is part of it. The
 * rule reads the syntax tree only, so a step is a unary helper by name (`UNARY_STEPS`) other than a constructor
 * (`Option.fromUndefinedOr(value)`, `Effect.sync(f)`).
 */
export const preferPipe = defineRule({
  create: (context) => {
    const imports: ProgramImports = {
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
        reportPipedSubject(context, node, imports);
        reportNesting(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a pipe for data-first Effect module calls nested more than two deep, nested steps that take their subject alone, or calls wrapped around a pipe.',
    },
    messages: {
      nestedCalls: 'These {{depth}} data-first calls nest inside-out. Write them as `pipe(subject, Module.step(…), …)` in the order they run, or with a short `.pipe(…)` suffix for an Effect; inside `Effect.gen`, `yield*` an intermediate Effect instead.',
      nestedSteps: 'These nested calls each take their subject alone and read inside-out. Write them as `subject.pipe(Module.step, …)` in the order they run; inside `Effect.gen`, `yield*` an intermediate Effect instead.',
      pipedSubject: '`{{helper}}` takes a `pipe` as its subject. Make the call a step of that pipe: `pipe(…, {{helper}}(…))`, or `value.pipe(…, {{helper}}(…))` when the subject is a `.pipe`.',
      pipedSubjectStep: '`{{helper}}` takes a `pipe` as its subject. Make the helper the last step of that pipe: `pipe(…, {{helper}})`, or `value.pipe(…, {{helper}})` when the subject is a `.pipe`.',
    },
    type: 'suggestion',
  },
});
