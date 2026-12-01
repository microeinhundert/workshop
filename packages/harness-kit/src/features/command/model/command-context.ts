import { Array, Data, Function, Option, pipe, String } from 'effect';

import type { CommandCall } from '#src/features/command/model/command-call.ts';
import type { CommandTable } from '#src/features/command/model/command-table.ts';
import { checkedRegExp, type RegExpText } from '#src/shared/model/regexp-text.ts';

/**
 * Where the context of a command comes from: its flag names it, or a command prints it.
 */
export type ContextSource = Data.TaggedEnum<{
  readonly Lookup: {
    readonly argv: readonly [string, ...string[]];
  };
  readonly Named: {
    readonly name: string;
  };
}>;

/**
 * Builds and matches a {@link ContextSource}.
 */
export const ContextSource = Data.taggedEnum<ContextSource>();

/**
 * The value of an option of a command, written as `<flag> <value>` or `<flag>=<value>`, anywhere in its arguments.
 */
export const optionValue = (args: readonly string[], flag: string) => {
  const joined = String.concat(flag, '=');

  return Array.findFirst(args, (arg, index) => {
    if (arg === flag) {
      return Array.get(args, index + 1);
    }

    return pipe(arg, Option.liftPredicate(String.startsWith(joined)), Option.map(String.slice(joined.length)));
  });
};

/**
 * The options of a command a context command is given: each of `passFlags` the command carries, with its value.
 */
const passedOptions = (passFlags: readonly string[], call: CommandCall) => {
  return Array.flatMap(passFlags, (flag) => {
    return Option.match(optionValue(call.args, flag), {
      onNone: Array.empty<string>,
      onSome: (value) => {
        return [flag, value];
      },
    });
  });
};

/**
 * Where the context of a command comes from: its flag, else the table's context command, given the options of the
 * command it passes on; none when neither gives one, which leaves the context unknown.
 */
export const contextSource = (table: CommandTable, call: CommandCall): Option.Option<ContextSource> => {
  const context = table.context ?? {};

  const named = Option.flatMap(Option.fromUndefinedOr(context.flag), (flag) => {
    return optionValue(call.args, flag);
  });

  const lookup = Option.map(Option.fromUndefinedOr(context.command), ([program, ...rest]) => {
    return ContextSource.Lookup({
      argv: [program, ...passedOptions(context.passFlags ?? [], call), ...rest],
    });
  });

  return Option.orElse(
    Option.map(named, (name) => {
      return ContextSource.Named({
        name,
      });
    }),
    Function.constant(lookup),
  );
};

/**
 * Whether a context is a production context: it matches one of the production patterns; an unknown context counts as
 * the table's `context.unknown`, or as production without it.
 */
export const isProductionContext = (table: CommandTable, production: readonly RegExpText[], context: Option.Option<string>) => {
  const counted = Option.orElse(context, () => {
    return Option.fromUndefinedOr(table.context?.unknown);
  });

  return Option.match(counted, {
    onNone: Function.constant(true),
    onSome: (name) => {
      return Array.some(production, (pattern) => {
        return checkedRegExp(pattern).test(name);
      });
    },
  });
};
