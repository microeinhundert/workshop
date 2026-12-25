import { Array, Effect, Function, Match, Option, pipe, Predicate, Ref } from 'effect';
import { CliConfig, CliOutput, Command, CommandSpec, type GlobalFlag, type HelpDoc } from 'effect/cli';

/**
 * A flag of a command, as its help shows it, with its negated form and whether it is on by default.
 */
export interface FlagReference {
  readonly aliases: readonly string[];
  /**
   * What its help says of it; empty when the flag has none.
   */
  readonly description: string;
  /**
   * Whether a boolean flag is on in every run whose command line leaves it out (`Flag.withDefault(true)`), which its
   * help does not show; false for a flag that is not boolean, for one that has no default, and where the environment, a
   * prompt or an effect is asked first, whose answer only a run knows. The default is read as the flag's own value, so
   * a boolean flag that is mapped (`Flag.map`) or is one of an `orElse` may be told wrongly.
   */
  readonly isOnByDefault: boolean;
  readonly name: string;
  /**
   * The form that sets a boolean flag to false, which its help does not show: `--no-<name>` unless the flag renames it
   * (`Flag.withNegation`); `null` when the flag has none, as every flag that is not boolean.
   */
  readonly negation: null | string;
  readonly required: boolean;
  readonly type: string;
}

/**
 * A positional argument of a command, as its help shows it.
 */
export interface ArgumentReference {
  readonly description: string;
  readonly name: string;
  readonly required: boolean;
  readonly type: string;
  readonly variadic: boolean;
}

/**
 * One command of the command line: its words from the root on (the tool's name first), what it does, how it is called,
 * its arguments, its flags (its own, then those a command above it shares with it, `Command.withSharedFlags`), the
 * names of its subcommands, and the global flags it takes.
 */
export interface CommandReference {
  readonly arguments: readonly ArgumentReference[];
  readonly description: string;
  readonly flags: readonly FlagReference[];
  readonly globalFlags: readonly FlagReference[];
  readonly path: readonly string[];
  readonly subcommands: readonly string[];
  readonly usage: string;
}

/**
 * The description of a flag or argument, empty when it has none.
 */
const descriptionOf = Option.getOrElse(Function.constant(''));

/**
 * Whether a flag of a command's spec is a variadic that may be left out (`Flag.atLeast(0)`): help marks a flag required
 * unless it is `Flag.optional`, so such a flag reads as required there.
 */
const isLeftOutVariadic = (flag: CommandSpec.Flag) => {
  return Predicate.isNotUndefined(flag.variadic) && !flag.required;
};

/**
 * Whether a flag of a command's spec is a boolean one that is on in every run that leaves it out: the first thing the
 * parser asks for a missing value is the default itself, before the environment, a prompt or an effect could say other.
 */
const isOnByDefault = (flag: CommandSpec.Flag) => {
  return (
    Predicate.isTagged(flag.type, 'Boolean') &&
    Option.exists(Array.head(flag.fallbacks), (fallback) => {
      return Predicate.isTagged(fallback, 'Default') && fallback.value === true;
    })
  );
};

/**
 * A flag as its help shows it, with what the help leaves out read from the flag of the same name in the given ones of
 * the command's spec: its negated form, whether it is on by default, and that a variadic may be left out.
 */
const flagReference = (specFlags: readonly CommandSpec.Flag[]) => {
  return (flag: HelpDoc.FlagDoc): FlagReference => {
    const specFlag = Array.findFirst(specFlags, ({ name }) => {
      return name === flag.name;
    });

    const negation = Option.flatMapNullishOr(specFlag, (found) => {
      return found.negation;
    });

    return {
      aliases: flag.aliases,
      description: descriptionOf(flag.description),
      isOnByDefault: Option.exists(specFlag, isOnByDefault),
      name: flag.name,
      negation: pipe(
        negation,
        Option.map((name) => {
          return `--${name}`;
        }),
        Option.getOrNull,
      ),
      required: flag.required && !Option.exists(specFlag, isLeftOutVariadic),
      type: flag.type,
    };
  };
};

/**
 * Whether a flag of a command's spec is a global one, which may have the name of one of the command's flags.
 */
const isGlobal = (flag: CommandSpec.Flag) => {
  return Predicate.isTagged(flag.scope, 'Global');
};

/**
 * The flags of the command at the given path below the root as its spec has them, the global ones and the given
 * built-in ones included.
 */
const specFlagsAt = (root: Command.Command.Any, path: readonly string[], builtIns: readonly GlobalFlag.BuiltIn[]) => {
  const command = CommandSpec.resolve(root, [root.name, ...path], {
    builtIns,
  });

  return Option.match(command, {
    onNone: Function.constant<readonly CommandSpec.Flag[]>([]),
    onSome: (spec) => {
      return spec.flags;
    },
  });
};

/**
 * A positional argument as its help shows it.
 */
const argumentReference = (argument: HelpDoc.ArgDoc): ArgumentReference => {
  return {
    description: descriptionOf(argument.description),
    name: argument.name,
    required: argument.required,
    type: argument.type,
    variadic: argument.variadic,
  };
};

/**
 * The help of a command, as the reference holds it, with the flags of the command's spec.
 */
const commandReference = (doc: HelpDoc.HelpDoc, specFlags: readonly CommandSpec.Flag[]): CommandReference => {
  const globalSpecFlags = Array.filter(specFlags, isGlobal);
  const commandSpecFlags = Array.filter(specFlags, Predicate.not(isGlobal));

  return {
    arguments: Array.map(doc.args ?? [], argumentReference),
    description: doc.description,
    flags: Array.map([...doc.flags, ...(doc.inheritedFlags ?? [])], flagReference(commandSpecFlags)),
    globalFlags: Array.map(doc.globalFlags ?? [], flagReference(globalSpecFlags)),
    path: doc.commandPath ?? [],
    subcommands: Array.flatMap(doc.subcommands ?? [], (group) => {
      return Array.map(group.commands, (command) => {
        return command.name;
      });
    }),
    usage: doc.usage,
  };
};

/**
 * Every command of the tree with the words below the root that name it, the root's (none) first, each command before
 * its subcommands.
 */
const commandsWithPaths = (command: Command.Command.Any, path: readonly string[]): readonly (readonly [Command.Command.Any, readonly string[]])[] => {
  const subcommands = Array.flatMap(command.subcommands, (group) => {
    return group.commands;
  });

  return [
    [command, path],
    ...Array.flatMap(subcommands, (subcommand) => {
      return commandsWithPaths(subcommand, [...path, subcommand.name]);
    }),
  ];
};

/**
 * A presenter that keeps the help document of every event that carries one, in the given list, and prints nothing.
 */
const keepingHelp = (docs: Ref.Ref<readonly HelpDoc.HelpDoc[]>): CliOutput.Presenter => {
  /**
   * Keeps the help document of an event.
   */
  const keep = (event: { readonly helpDoc: HelpDoc.HelpDoc }) => {
    return Ref.update(docs, Array.append(event.helpDoc));
  };

  return {
    present: Match.typeTags<CliOutput.Presenter.Event, Effect.Effect<void>>()({
      Help: keep,
      InvalidInvocation: keep,
      Version: Function.constant(Effect.void),
    }),
  };
};

/**
 * Every command of a kit's command line, from the help `--help` gives for each, read from its `effect/cli` tree itself:
 * a presenter keeps each help document instead of printing it, the root's first, each command before its subcommands.
 * Help runs no command, so the services the tree names are never used. What the help leaves out of a flag comes from
 * the command's spec (`CommandSpec`). A kit's docs generate their command-line reference from it.
 */
export const commandReferences = Effect.fn('commandReferences')(function* <Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) {
  const { builtIns } = yield* CliConfig.CliConfig;
  const docs = yield* Ref.make<readonly HelpDoc.HelpDoc[]>([]);

  const presenter = keepingHelp(docs);

  const run = Command.runWith(command, {
    version: '0.0.0',
  });

  const commands = commandsWithPaths(command, []);

  yield* Effect.forEach(
    commands,
    ([, path]) => {
      return Effect.provideService(run([...path, '--help']), CliOutput.Presenter, presenter);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const helps = yield* Ref.get(docs);

  return Array.map(Array.zip(helps, commands), ([help, [, path]]) => {
    return commandReference(help, specFlagsAt(command, path, builtIns));
  });
});
