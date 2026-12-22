import { Array, Function, HashSet, MutableList, MutableRef, Option, pipe, Predicate, Schema, String, Struct } from 'effect';

import { type CommandLineWalk, type DerivedScript, type FileRedirection, type Invocation, type Location, type PossibleWalk, Wrapper } from '#src/features/invocation/model/invocation.ts';
import { POSSIBLE_READING } from '#src/features/invocation/model/possible-reading.ts';
import { producedText } from '#src/features/invocation/model/produced-text.ts';
import { type GivenEnvironment, type Outcome, type Reading, settled, type TextReader, type Walk } from '#src/features/invocation/model/reading.ts';
import { makeShell, type Shell, withFunction } from '#src/features/invocation/model/shell-state.ts';
import { type SimpleOutcome, stageless, walkSimpleCommand } from '#src/features/invocation/model/simple-invocation.ts';
import { emitEach, emitPipe } from '#src/features/invocation/model/stage-emission.ts';
import { affordsPipeline, isSpent, walkLookup } from '#src/features/invocation/model/walk-budget.ts';
import { recordRedirections, type Stage, walkApart, walkDerived } from '#src/features/invocation/model/walk.ts';
import { WRITTEN_READING } from '#src/features/invocation/model/written-reading.ts';
import { type Command, type FunctionDefinition, type Pipeline, type Script, SimpleCommand, type Statement } from '#src/features/syntax/model/syntax-tree.ts';
import { allPipelines, commandWords, wordScripts } from '#src/features/syntax/model/traverse.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * A command of a pipeline as the walk found it: what walking it gave, and where it stands in the pipeline.
 */
interface PipelineStep {
  readonly index: number;
  readonly outcome: SimpleOutcome;
}

/**
 * The commands that move the shell they run in, read by name: `cd`, `pushd`, `popd` and a script it sources.
 */
const MOVES = ['.', 'cd', 'popd', 'pushd', 'source'];

/**
 * The words in front of a command that run it in the same shell (`builtin cd`, `command cd`, `eval cd …`).
 */
const PASSING = ['builtin', 'command', 'eval'];

/**
 * The program a simple command runs in the shell it is in: its first word past `builtin`, `command` and `eval`, read up
 * to its first space (`eval 'cd /srv'` runs `cd`).
 */
const currentShellProgram = (command: SimpleCommand) => {
  return pipe(
    Array.findFirst(Array.map(command.words, wordText), (text) => {
      return !Array.contains(PASSING, text);
    }),
    Option.map((text) => {
      return pipe(text, String.trim, String.split(' '), Array.headNonEmpty);
    }),
  );
};

/**
 * The programs a script runs in the shell it is in, those of the scripts it nests included.
 */
const programsOf = (script: Script) => {
  return pipe(
    allPipelines(script),
    Array.flatMap(({ commands }) => {
      return Array.filter(commands, Schema.is(SimpleCommand));
    }),
    Array.flatMap((command) => {
      return Option.toArray(currentShellProgram(command));
    }),
    HashSet.fromIterable,
  );
};

/**
 * The shells after a function definition: the function's name among the movers of a shell when a command anywhere in
 * its body moves it (a `cd`, `pushd`, `popd`, a sourced script, a call of another function that moves), so that a call
 * of it loses the folder. The body is read once, not walked again: a move it balances out still counts, and nested
 * definitions cost no more than their size.
 */
const afterDefinition = ({ body, name }: FunctionDefinition, shells: readonly Shell[]) => {
  const programs = programsOf(body);

  return Array.map(shells, (shell) => {
    const moves = Array.some([...MOVES, ...shell.movers], (program) => {
      return HashSet.has(programs, program);
    });

    return withFunction(shell, {
      moves,
      name,
    });
  });
};

/**
 * Records the file redirections of a compound command, then walks the scripts it runs, from the shells it starts in, as
 * the walk's reading takes them, or apart from those shells for a subshell and a function body.
 */
const walkCompound = (command: Exclude<Command, SimpleCommand>, shells: readonly Shell[], walk: Walk): Outcome => {
  walkApart(walk, Array.flatMap(commandWords(command), wordScripts), shells);

  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    walkApart(walk, [command.body], shells);

    return settled(afterDefinition(command, shells));
  }

  Array.forEach(shells, (shell) => {
    recordRedirections(walk, command.redirections, {
      lookup: walkLookup(walk, shell),
      shell,
    });
  });

  if (Predicate.isTagged(command, 'Subshell')) {
    walkApart(walk, [command.body], shells);

    return settled(shells);
  }

  return walk.reading.afterCompound(command, shells, walk);
};

/**
 * Walks one command of a pipe from each of the shells the pipe may run in: a simple command gives its outcome at each
 * shell's place, a compound command emits what it runs and gives none that is a stage.
 */
const walkStage = (command: Command, shells: readonly Shell[], walk: Walk): readonly SimpleOutcome[] => {
  if (Predicate.isTagged(command, 'SimpleCommand')) {
    return walkSimpleCommand(command, shells, walk);
  }

  const outcome = walkCompound(command, shells, walk);

  return Array.map(shells, Function.constant(stageless(outcome)));
};

/**
 * The wrappers of a shell a pipe gives its script: the stage's own, then the shell itself, reading its input.
 */
const inputWrappers = (stage: Option.Option<Stage>) => {
  return Array.flatMap(Option.toArray(stage), ({ argv, wrappers }) => {
    return Array.append(
      wrappers,
      Wrapper.make({
        argv,
        runs: 'input',
      }),
    );
  });
};

/**
 * What a command gives the script it reads from a pipe: its prefixes and those of its wrappers.
 */
const givenBy = ({ stage }: SimpleOutcome): GivenEnvironment => {
  return Option.match(stage, {
    onNone: Function.constant({}),
    onSome: Struct.get('given'),
  });
};

/**
 * What walking a pipe needs beside its pipeline: how its words read in the shell its commands run in, and the walk.
 */
interface PipeWalk {
  readonly reader: TextReader;
  readonly walk: Walk;
}

/**
 * The stage of a pipeline's command, or nothing when the command is a shell the previous command's output gives a
 * script (`echo … | sh`), which is walked as a script of its own instead.
 */
const fedStage = (pipeline: Pipeline, { index, outcome }: PipelineStep, { reader, walk }: PipeWalk) => {
  const fed = pipe(
    Option.liftPredicate(outcome, ({ readsInput }) => {
      return readsInput;
    }),
    Option.flatMap(() => {
      return Array.get(pipeline.commands, index - 1);
    }),
    Option.filter(Schema.is(SimpleCommand)),
    Option.flatMap((command) => {
      return producedText(command, reader);
    }),
  );

  return Option.match(fed, {
    onNone: () => {
      return outcome.stage;
    },
    onSome: (text) => {
      Array.forEach(outcome.after, (shell) => {
        walkDerived(walk, walk.reading.childShell(shell, givenBy(outcome)), {
          remote: false,
          span: pipeline.span,
          text,
          wrappers: inputWrappers(outcome.stage),
        });
      });

      return Option.none();
    },
  });
};

/**
 * Walks a pipeline of several commands from each of the shells it may run in, each command in a subshell of its own,
 * which leaves those shells as they were.
 */
const walkPipe = (pipeline: Pipeline, shells: readonly Shell[], walk: Walk) => {
  const outcomes = Array.map(pipeline.commands, (command) => {
    return walkStage(command, shells, walk);
  });

  Array.forEach(shells, (shell, place) => {
    const reader = walk.reading.textReader(walkLookup(walk, shell));

    const stages = Array.map(outcomes, (perShell, index) => {
      return Option.flatMap(Array.get(perShell, place), (outcome) => {
        return fedStage(
          pipeline,
          {
            index,
            outcome,
          },
          {
            reader,
            walk,
          },
        );
      });
    });

    emitPipe(walk, pipeline, Array.getSomes(stages));
  });
};

/**
 * The stage of an outcome, where it has one.
 */
const stagesOf = ({ stage }: SimpleOutcome) => {
  return Option.toArray(stage);
};

/**
 * Emits what a simple command that is a pipeline of its own runs, from its outcome in each shell it may run in, and
 * gives the shells it leaves from any of them.
 */
const loneOutcome = (pipeline: Pipeline, outcomes: readonly SimpleOutcome[], walk: Walk): Outcome => {
  emitEach(walk, pipeline, Array.flatMap(outcomes, stagesOf));

  return {
    after: Array.flatMap(outcomes, Struct.get('after')),
    failed: Array.flatMap(outcomes, Struct.get('failed')),
    succeeded: Array.flatMap(outcomes, Struct.get('succeeded')),
  };
};

/**
 * Walks a pipeline: a lone command runs in the current shell, which its `cd` moves; several run as a pipe. One no shell
 * reaches, or the walk's budget does not cover, is left out.
 */
const walkPipeline = (pipeline: Pipeline, shells: readonly Shell[], walk: Walk): Outcome => {
  const { commands } = pipeline;

  if (!Array.isReadonlyArrayNonEmpty(shells) || !affordsPipeline(walk, pipeline, shells)) {
    return settled(shells);
  }

  if (!Predicate.isTupleOf(commands, 1)) {
    walkPipe(pipeline, shells, walk);

    return settled(shells);
  }

  if (!Predicate.isTagged(commands[0], 'SimpleCommand')) {
    return walkCompound(commands[0], shells, walk);
  }

  return loneOutcome(pipeline, walkSimpleCommand(commands[0], shells, walk), walk);
};

/**
 * Walks a statement from the shells it may run in; one sent to the background runs in a subshell of its own.
 */
const walkStatement = ({ background, body }: Statement, shells: readonly Shell[], walk: Walk): Outcome => {
  const outcome = walk.reading.afterList(body, shells, walk);

  if (background) {
    return settled(shells);
  }

  return outcome;
};

/**
 * Walks a script statement by statement, each from the shells the one before it may leave. A script of one statement is
 * walked without a loop around it, whose frames would count against how deeply a line may nest.
 */
const walkScript = ({ statements }: Script, shells: readonly Shell[], walk: Walk): Outcome => {
  if (Predicate.isTupleOf(statements, 1)) {
    return walkStatement(statements[0], shells, walk);
  }

  return Array.reduce(statements, settled(shells), ({ after }, statement) => {
    return walkStatement(statement, after, walk);
  });
};

/**
 * Walks a parsed command line from `location` once under a reading: what it finds, and the folders the line may leave
 * the shell in. It throws where the line nests too deeply for the call stack.
 */
const walkLine = (script: Script, location: Location, reading: Reading) => {
  const walk: Walk = {
    budget: MutableRef.make(reading.budget),
    derived: MutableList.make<DerivedScript>(),
    found: MutableList.make<Invocation>(),
    location,
    partial: MutableRef.make(false),
    reading,
    redirected: MutableList.make<FileRedirection>(),
    remote: false,
    segment: Option.none(),
    walkPipeline,
    walkScript,
    wrappers: [],
  };

  const { after } = walkScript(script, [makeShell(location)], walk);

  return {
    ends: Array.dedupe(Array.map(after, Struct.get('cwd'))),
    found: {
      derived: MutableList.toArray(walk.derived),
      invocations: MutableList.toArray(walk.found),
      partial: MutableRef.get(walk.partial) || isSpent(walk),
      redirections: MutableList.toArray(walk.redirected),
    },
  };
};

/**
 * Walks a parsed command line from `location` once, collecting the commands it would run, the files it redirects and
 * the scripts its wrappers run, parsed again: what `invocations` and `fileRedirections` give, the derived scripts, for
 * a caller that reads their syntax trees too (a guard scanning every script a line runs for text bash evaluates), and
 * the folder the line leaves the shell in. It reads the line as it is written, every part of it run
 * (`WRITTEN_READING`), and throws where the line exceeds a limit (`exceedsLimits`), as every walk does.
 */
export const commandLineWalk = (script: Script, location: Location): CommandLineWalk => {
  const { ends, found } = walkLine(script, location, WRITTEN_READING);

  return {
    ...found,
    end: Option.flatten(Array.head(ends)),
  };
};

/**
 * Walks a parsed command line from `location` through the shells it may leave (`POSSIBLE_READING`), for a guard that
 * must not miss a command: a command is given once for each shell it may run in, and `ends` holds the folders the line
 * may leave the shell in. A guard judges it beside `commandLineWalk`, never in its place, so that following more of the
 * shell can only add to what it finds. It stops, and is `partial`, once its budget of work is spent.
 */
export const possibleWalk = (script: Script, location: Location): PossibleWalk => {
  const { ends, found } = walkLine(script, location, POSSIBLE_READING);

  return {
    ...found,
    ends,
  };
};

/**
 * The commands a parsed command line would run, in the order they appear, each with its folder followed through
 * `cd`, `pushd` and `popd` from `location`, its environment from `NAME=value` prefixes and `env`, the wrappers it hides
 * behind (`sudo`, `env`, `timeout 5`, `xargs`, `ssh host`, `sh -c`, `eval`, a pipe or heredoc into a shell), and its
 * segment of the text. Substitutions, and the scripts of `sh -c`, `eval` and the like, are walked again; a pipe of
 * commands that all run as commands of their own is one `PipedCommand`.
 */
export const invocations = (script: Script, location: Location): readonly Invocation[] => {
  return commandLineWalk(script, location).invocations;
};

/**
 * The file redirections of a parsed command line, in the order they appear, each with the file it names from the folder
 * its command runs in, followed from `location` as `invocations` follows it: those of simple commands (a redirection
 * without a command too), of compound commands, of substitutions and of the scripts of `sh -c`, `eval` and the like.
 * Heredocs and here-strings open no file and are left out.
 */
export const fileRedirections = (script: Script, location: Location): readonly FileRedirection[] => {
  return commandLineWalk(script, location).redirections;
};
