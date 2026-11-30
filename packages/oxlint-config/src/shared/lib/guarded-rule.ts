import { Array, Formatter, Function, MutableHashSet, Option, pipe, Predicate, Record, Result, String } from 'effect';
import type { Context, ESTree, Rule } from 'vite-plus/lint/plugins';

/**
 * The visitor functions of a rule by selector, each taking the node it visits.
 */
type Handlers = { readonly [Key in string]: ((node: ESTree.Node) => void) | undefined };

/**
 * The rules that have crashed in this process. A crashed rule reports once and then stays quiet, so one defect in a rule is
 * one line of output, not a stack for every linted file.
 */
const crashedRules = MutableHashSet.empty<string>();

/**
 * The first line of the stack that is not the message: where the crash happened.
 */
const firstFrame = (error: Error): string => {
  return pipe(
    Option.fromNullishOr(error.stack),
    Option.map(String.split('\n')),
    Option.flatMap(Array.get(1)),
    Option.match({
      onNone: Function.constant(''),
      onSome: (frame) => {
        return String.concat(' ', String.trim(frame));
      },
    }),
  );
};

/**
 * The one line a crash reports, its cause first: the message of the thrown error and where it was thrown, then which rule
 * failed.
 */
const crashMessage = (name: string, cause: unknown): string => {
  const detail = Predicate.isError(cause) ? String.concat(cause.message, firstFrame(cause)) : Formatter.format(cause);

  return `${detail} (the rule studio/${name} crashed and reports no more in this run)`;
};

/**
 * Records a crash of the rule and, the first time, reports it on the file being linted.
 */
const reportCrash = (name: string, context: Context, cause: unknown) => {
  if (MutableHashSet.has(crashedRules, name)) {
    return;
  }

  MutableHashSet.add(crashedRules, name);
  context.report({
    message: crashMessage(name, cause),
    node: context.sourceCode.ast,
  });
};

/**
 * Runs one step of a rule and reports a crash instead of throwing it; a crashed rule's steps do nothing.
 */
const guardedStep = (name: string, context: Context, step: () => void) => {
  if (MutableHashSet.has(crashedRules, name)) {
    return;
  }

  Result.match(Result.try(step), {
    onFailure: (cause) => {
      reportCrash(name, context, cause);
    },
    onSuccess: Function.constVoid,
  });
};

/**
 * The visitors of a rule with each of them guarded.
 */
const guardedVisitors = (name: string, context: Context, visitors: Handlers): Handlers => {
  return Record.map(visitors, (visitor) => {
    return (node: ESTree.Node) => {
      guardedStep(name, context, () => {
        visitor?.(node);
      });
    };
  });
};

/**
 * A rule whose crashes are reported once, cause first. Oxlint prints the full stack of a rule that throws once for every
 * linted file, which buries the cause; here the first crash of the rule becomes one diagnostic and the rule is skipped
 * for the rest of the run. A rule written with `createOnce` is returned as it is.
 */
export const guardedRule = (name: string, rule: Rule): Rule => {
  if (Predicate.hasProperty(rule, 'createOnce')) {
    return rule;
  }

  return {
    ...rule,
    create: (context) => {
      return Result.match(
        Result.try(() => {
          return rule.create?.(context) ?? {};
        }),
        {
          onFailure: (cause) => {
            reportCrash(name, context, cause);

            return {};
          },
          onSuccess: (visitors) => {
            return guardedVisitors(name, context, visitors);
          },
        },
      );
    },
  };
};
