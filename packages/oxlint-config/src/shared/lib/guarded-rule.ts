import { Array, Formatter, Function, MutableRef, Option, pipe, Predicate, Record, Result, String } from 'effect';
import type { Context, ESTree, Rule } from 'vite-plus/lint/plugins';

/**
 * The visitor functions of a rule by selector, each taking the node it visits.
 */
type Handlers = { readonly [Key in string]: ((node: ESTree.Node) => void) | undefined };

/**
 * Whether the rule has crashed. A crashed rule reports once and then stays quiet, so one defect in a rule is one line
 * of output, not a stack for every linted file.
 */
type Crashed = MutableRef.MutableRef<boolean>;

/**
 * One rule's guard on the file being linted: the rule's name, whether it has crashed, and the context it reports
 * through.
 */
interface Guard {
  readonly context: Context;
  readonly crashed: Crashed;
  readonly name: string;
}

/**
 * Whether a trimmed stack line is a call frame rather than a line of the message.
 */
const isFrame = String.startsWith('at ');

/**
 * Whether a frame runs code of an installed package, such as the Effect helper that built the error.
 */
const isDependencyFrame = String.includes('/node_modules/');

/**
 * Whether a stack line is a call frame. A message spanning several lines is skipped, since only frames start with `at`.
 */
const isStackFrame = (line: string) => {
  return isFrame(String.trim(line));
};

/**
 * Where the crash happened: the first frame of the stack outside the installed packages, or the first frame when every
 * one is inside them.
 */
const firstFrame = (error: Error): string => {
  return pipe(
    Option.fromNullishOr(error.stack),
    Option.map((stack) => {
      return Array.filter(String.split(stack, '\n'), isStackFrame);
    }),
    Option.flatMap((frames) => {
      return Option.orElse(Array.findFirst(frames, Predicate.not(isDependencyFrame)), () => {
        return Array.head(frames);
      });
    }),
    Option.match({
      onNone: Function.constant(''),
      onSome: (frame) => {
        return String.concat(' ', String.trim(frame));
      },
    }),
  );
};

/**
 * The cause an error wraps, as `Formatter` renders it, so a wrapped error reports its root too.
 */
const nestedCause = (error: Error): string => {
  if (Predicate.isUndefined(error.cause)) {
    return '';
  }

  return pipe(' (cause: ', String.concat(Formatter.format(error.cause)), String.concat(')'));
};

/**
 * The one line a crash reports, its cause first: the message of the thrown error, the cause it wraps and where it was
 * thrown, then which rule failed.
 */
const crashMessage = (name: string, cause: unknown): string => {
  const detail = Predicate.isError(cause) ? pipe(cause.message, String.concat(nestedCause(cause)), String.concat(firstFrame(cause))) : Formatter.format(cause);

  return `${detail} (the rule ${name} crashed and reports no more in this run)`;
};

/**
 * Records a crash of the rule and, the first time, reports it on the file being linted.
 */
const reportCrash = ({ context, crashed, name }: Guard, cause: unknown) => {
  if (MutableRef.get(crashed)) {
    return;
  }

  MutableRef.set(crashed, true);
  context.report({
    message: crashMessage(name, cause),
    node: context.sourceCode.ast,
  });
};

/**
 * Runs one step of a rule and reports a crash instead of throwing it; a crashed rule's steps do nothing.
 */
const guardedStep = (guard: Guard, step: () => void) => {
  if (MutableRef.get(guard.crashed)) {
    return;
  }

  Result.match(Result.try(step), {
    onFailure: (cause) => {
      reportCrash(guard, cause);
    },
    onSuccess: Function.constVoid,
  });
};

/**
 * The visitors of a rule with each of them guarded.
 */
const guardedVisitors = (guard: Guard, visitors: Handlers): Handlers => {
  return Record.map(visitors, (visitor) => {
    return (node: ESTree.Node) => {
      guardedStep(guard, () => {
        visitor?.(node);
      });
    };
  });
};

/**
 * Runs a rule's `create` under its guard: nothing once the rule has crashed, the guarded visitors otherwise, and no
 * visitors when `create` itself throws.
 */
const guardedCreate = (guard: Guard, rule: Rule): Handlers => {
  if (MutableRef.get(guard.crashed)) {
    return {};
  }

  return Result.match(
    Result.try(() => {
      return rule.create?.(guard.context) ?? {};
    }),
    {
      onFailure: (cause) => {
        reportCrash(guard, cause);

        return {};
      },
      onSuccess: (visitors) => {
        return guardedVisitors(guard, visitors);
      },
    },
  );
};

/**
 * A rule whose crashes are reported once, cause first. Oxlint prints the full stack of a rule that throws once for
 * every linted file, which buries the cause; here the first crash of the rule becomes one diagnostic and the rule is
 * skipped for as long as the process lives (one lint run; in an editor's language server, until it restarts). `name` is
 * the rule's qualified name, its plugin's namespace and the rule (`house/no-foo`), which the diagnostic names. A rule
 * written with `createOnce` is returned as it is. `crashed` starts false unless a test starts from a crash.
 */
export const guardedRule = (name: string, rule: Rule, crashed: Crashed = MutableRef.make(false)): Rule => {
  if (Predicate.hasProperty(rule, 'createOnce')) {
    return rule;
  }

  return {
    ...rule,
    create: (context) => {
      return guardedCreate(
        {
          context,
          crashed,
          name,
        },
        rule,
      );
    },
  };
};
