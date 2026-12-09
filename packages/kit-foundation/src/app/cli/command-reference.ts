import { Array, Effect, Function, Match, Option, Ref } from 'effect';
import { CliOutput, Command, type HelpDoc } from 'effect/cli';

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
 * One command of the command line: its words from the root on (the tool's name first), what it does, how it is called, its own flags and
 * arguments, the names of its subcommands, and the global flags it takes.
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
 * A flag as its help shows it.
 */
const flagReference = (flag: HelpDoc.FlagDoc): FlagReference => {
  return {
    aliases: flag.aliases,
    description: descriptionOf(flag.description),
    name: flag.name,
    required: flag.required,
    type: flag.type,
  };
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
const commandReference = (doc: HelpDoc.HelpDoc): CommandReference => {
  return {
    arguments: Array.map(doc.args ?? [], argumentReference),
    description: doc.description,
    flags: Array.map(doc.flags, flagReference),
    globalFlags: Array.map(doc.globalFlags ?? [], flagReference),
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
 * The words below the root of every command of the tree, the root's (none) first, each command before its
 * subcommands.
 */
const commandPaths = (command: Command.Command.Any, path: readonly string[]): readonly (readonly string[])[] => {
  const subcommands = Array.flatMap(command.subcommands, (group) => {
    return group.commands;
  });

  return [
    path,
    ...Array.flatMap(subcommands, (subcommand) => {
      return commandPaths(subcommand, [...path, subcommand.name]);
    }),
  ];
};

/**
 * Every command of a kit's command line, from the help `--help` gives for each, read from its `effect/cli` tree itself:
 * a presenter keeps each help document instead of printing it, the root's first, each command before its subcommands.
 * Help runs no command, so the services the tree names are never used. A kit's docs generate their command-line
 * reference from it.
 */
export const commandReferences = Effect.fn('commandReferences')(function* <Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) {
  const docs = yield* Ref.make<readonly HelpDoc.HelpDoc[]>([]);

  /**
   * Keeps the help document of an event.
   */
  const keep = (event: { readonly helpDoc: HelpDoc.HelpDoc }) => {
    return Ref.update(docs, Array.append(event.helpDoc));
  };

  const presenter: CliOutput.Presenter = {
    present: Match.typeTags<CliOutput.Presenter.Event, Effect.Effect<void>>()({
      Help: keep,
      InvalidInvocation: keep,
      Version: Function.constant(Effect.void),
    }),
  };

  const run = Command.runWith(command, {
    version: '0.0.0',
  });

  yield* Effect.forEach(
    commandPaths(command, []),
    (path) => {
      return Effect.provideService(run([...path, '--help']), CliOutput.Presenter, presenter);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const helps = yield* Ref.get(docs);

  return Array.map(helps, commandReference);
});
