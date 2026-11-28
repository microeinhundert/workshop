import { Array, Function, HashMap, HashSet, Match, Option } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { DUAL_ARITIES, UNARY_STEPS } from '../shared/effect-helpers.ts';
import { memberName } from '../shared/member-name.ts';
import { importedPath, packageImports, type PackageImports } from '../shared/module-imports.ts';
import { unwrapParentheses } from '../shared/parentheses.ts';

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
    onNone: () => {
      return 1;
    },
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
 * Whether a callee is the `pipe` function of Effect, as `pipe`, `Function.pipe` or a local name of either.
 */
const isPipeFunction = (callee: ESTree.Node, imports: PackageImports): boolean => {
  return Option.exists(importedPath(imports, callee), (path) => {
    return path === 'pipe' || path === 'Function.pipe';
  });
};

/**
 * Whether an expression is a `pipe` call, written as `pipe(…)` of Effect or as the method `value.pipe(…)`.
 */
const isPipeCall = (expression: ESTree.Node, imports: PackageImports): boolean => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return Match.value(callee).pipe(
        Match.discriminator('type')('MemberExpression', (member) => {
          return Option.contains(memberName(member), 'pipe');
        }),
        Match.orElse((function_) => {
          return isPipeFunction(function_, imports);
        }),
      );
    }),
    Match.orElse(() => {
      return false;
    }),
  );
};

/**
 * Whether the first argument of a call is a `pipe`, past any parentheses around it.
 */
const hasPipedSubject = (call: ESTree.CallExpression, imports: PackageImports): boolean => {
  return Option.exists(Array.head(call.arguments), (argument) => {
    return argument.type !== 'SpreadElement' && isPipeCall(unwrapParentheses(argument), imports);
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
 * The helper a call takes a `pipe` as its subject of: a `dual` that passes the arguments of its data-first form, or a
 * unary helper that is itself a `pipe` step.
 */
const pipedSubjectOf = (call: ESTree.CallExpression, imports: PackageImports): Option.Option<PipedSubject> => {
  if (!hasPipedSubject(call, imports)) {
    return Option.none();
  }

  return Option.flatMap(importedPath(imports, call.callee), (helper): Option.Option<PipedSubject> => {
    if (
      Option.exists(HashMap.get(DUAL_ARITIES, helper), (arity) => {
        return call.arguments.length >= arity;
      })
    ) {
      return Option.some({
        helper,
        messageId: 'pipedSubject',
      });
    }

    if (HashSet.has(UNARY_STEPS, helper) && call.arguments.length === 1) {
      return Option.some({
        helper,
        messageId: 'pipedSubjectStep',
      });
    }

    return Option.none();
  });
};

/**
 * Reports a call that takes a `pipe` as its subject.
 */
const reportPipedSubject = (context: Context, node: ESTree.CallExpression, imports: PackageImports): void => {
  Option.match(pipedSubjectOf(node, imports), {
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
    const imports = packageImports(context.sourceCode.ast, 'effect');

    return {
      CallExpression: (node) => {
        reportPipedSubject(context, node, imports);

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
