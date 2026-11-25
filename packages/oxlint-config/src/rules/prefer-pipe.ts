import { Array, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../shared/member-name.ts';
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
 * Rejects data-first calls of Effect modules nested more than two deep through their subjects; a `pipe` lists the
 * steps in the order they run.
 */
export const preferPipe = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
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
      description: 'Require a pipe for data-first Effect module calls nested more than two deep.',
    },
    messages: {
      nestedCalls: 'These {{depth}} data-first calls nest inside-out. Write them as `pipe(subject, Module.step(…), …)` in the order they run, or with a short `.pipe(…)` suffix for an Effect; inside `Effect.gen`, `yield*` an intermediate Effect instead.',
    },
    type: 'suggestion',
  },
});
