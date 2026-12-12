import { Array, Effect, Function, HashSet, Match, Option, pipe, Predicate, Ref, Result } from 'effect';
import { CliOutput, Command, CommandSpec, type HelpDoc } from 'effect/cli';

/**
 * A flag of a command, as its help shows it.
 */
export interface FlagReference {
  readonly aliases: readonly string[];
  /**
   * What its help says of it; empty when the flag has none.
   */
  readonly description: string;
  readonly name: string;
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
 * its own flags and arguments, the names of its subcommands, and the global flags it takes.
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
 * A flag as its help shows it, required unless the help or the given names of the flags that may be left out say it is
 * not.
 */
const flagReference = (leftOut: HashSet.HashSet<string>) => {
  return (flag: HelpDoc.FlagDoc): FlagReference => {
    return {
      aliases: flag.aliases,
      description: descriptionOf(flag.description),
      name: flag.name,
      required: flag.required && !HashSet.has(leftOut, flag.name),
      type: flag.type,
    };
  };
};

/**
 * The name of a flag of a command's spec when it is a variadic that may be left out (`Flag.atLeast(0)`): help marks a
 * flag required unless it is `Flag.optional`, so such a flag reads as required there.
 */
const requireLeftOutVariadicName = (flag: CommandSpec.Flag): Result.Result<string, void> => {
  if (Predicate.isUndefined(flag.variadic) || flag.required) {
    return Result.failVoid;
  }

  return Result.succeed(flag.name);
};

/**
 * The names of the flags of a command that accept zero occurrences, from the spec `CommandSpec.resolve` reads at the
 * command's path below the root (root name first).
 */
const leftOutFlags = (root: Command.Command.Any, path: readonly string[]): HashSet.HashSet<string> => {
  const flags = Option.match(CommandSpec.resolve(root, [root.name, ...path]), {
    onNone: Function.constant<readonly CommandSpec.Flag[]>([]),
    onSome: (spec) => {
      return spec.flags;
    },
  });

  return pipe(flags, Array.filterMap(requireLeftOutVariadicName), HashSet.fromIterable);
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
 * The help of a command, as the reference holds it.
 */
const commandReference = (doc: HelpDoc.HelpDoc, leftOut: HashSet.HashSet<string>): CommandReference => {
  return {
    arguments: Array.map(doc.args ?? [], argumentReference),
    description: doc.description,
    flags: Array.map(doc.flags, flagReference(leftOut)),
    globalFlags: Array.map(doc.globalFlags ?? [], flagReference(HashSet.empty())),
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
 * Help runs no command, so the services the tree names are never used. A kit's docs generate their command-line
 * reference from it.
 */
export const commandReferences = Effect.fn('commandReferences')(function* <Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) {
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
    return commandReference(help, leftOutFlags(command, path));
  });
});
