import { Array, Function, MutableList, MutableRef, Option, pipe, Predicate, Schema, Struct } from 'effect';

import { type CommandLineWalk, type DerivedScript, type FileRedirection, type Invocation, type Location, type PossibleWalk, Wrapper } from '#src/features/invocation/model/invocation.ts';
import { POSSIBLE_READING } from '#src/features/invocation/model/possible-reading.ts';
import { producedText } from '#src/features/invocation/model/produced-text.ts';
import { type FoundStage, type Outcome, type Placed, type Reading, type ScriptStart, settled, type Stage, type TextReader, type Walk } from '#src/features/invocation/model/reading.ts';
import { makeShell, type Shell } from '#src/features/invocation/model/shell-state.ts';
import { type SimpleOutcome, stageless, walkSimpleCommand } from '#src/features/invocation/model/simple-invocation.ts';
import { emitEach, emitPipe } from '#src/features/invocation/model/stage-emission.ts';
import { affordsCompound, affordsFeeding, affordsRedirections, walkLookup } from '#src/features/invocation/model/walk-costs.ts';
import { recordRedirections, walkApart, walkDerived } from '#src/features/invocation/model/walk.ts';
import { WRITTEN_READING } from '#src/features/invocation/model/written-reading.ts';
import type { ParseStop } from '#src/features/syntax/model/parse-result.ts';
import { type Command, type FunctionDefinition, type Pipeline, type Script, SimpleCommand, type Statement } from '#src/features/syntax/model/syntax-tree.ts';
import { commandWords, wordScripts } from '#src/features/syntax/model/traverse.ts';
import { isSpent, type Meter, unboundedMeter } from '#src/features/syntax/model/work-meter.ts';

/**
 * A command of a pipeline as the walk found it: what walking it gave, and where it stands in the pipeline.
 */
interface PipelineStep {
  readonly index: number;
  readonly outcome: SimpleOutcome;
}

/**
 * Records the file redirections of a compound command from each of the shells it starts in, as far as the walk may go.
 */
const recordCompoundRedirections = (walk: Walk, { redirections }: Exclude<Command, FunctionDefinition | SimpleCommand>, shells: readonly Shell[]) => {
  Array.forEach(shells, (shell) => {
    if (!affordsRedirections(walk, redirections)) {
      return;
    }

    recordRedirections(walk, redirections, {
      lookup: walkLookup(walk, shell),
      shell,
    });
  });
};

/**
 * Records the file redirections of a compound command, then walks the scripts it runs,
 * from the shells it starts in, as the walk's reading takes them, or apart from those
 * shells for a subshell and a function body. One past what the walk may cost is left out.
 */
const walkCompound = (command: Exclude<Command, SimpleCommand>, shells: readonly Shell[], walk: Walk): Outcome => {
  if (!affordsCompound(walk, command)) {
    return settled(shells);
  }

  walkApart(walk, Array.flatMap(commandWords(command), wordScripts), shells);

  if (Predicate.isTagged(command, 'FunctionDefinition')) {
    return settled(walk.reading.afterDefinition(command, shells, walk));
  }

  recordCompoundRedirections(walk, command, shells);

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
 * What a script reads from a pipe where the walk has no command that runs it.
 */
const NOTHING_GIVEN: ScriptStart = {
  folder: Option.none(),
  given: Function.constant({}),
};

/**
 * What walking a pipe needs beside its pipeline: how its words read in the shell its commands run in, and the walk.
 */
interface PipeWalk {
  readonly reader: TextReader;
  readonly walk: Walk;
}

/**
 * The script a pipeline's command reads from the one before it, where it is a shell without a script of its own and the
 * line holds what the one before it writes, which that is read once more for.
 */
const fedText = ({ commands }: Pipeline, { index, outcome }: PipelineStep, { reader, walk }: PipeWalk) => {
  return pipe(
    Option.liftPredicate(outcome, ({ readsInput }) => {
      return readsInput;
    }),
    Option.flatMap(() => {
      return Array.get(commands, index - 1);
    }),
    Option.filter(Schema.is(SimpleCommand)),
    Option.filter((command) => {
      return affordsFeeding(walk, command);
    }),
    Option.flatMap((command) => {
      return producedText(command, reader);
    }),
  );
};

/**
 * The stage of a pipeline's command, or nothing when the command is a shell the previous command's output gives a
 * script (`echo … | sh`), which is walked as a script of its own instead.
 */
const fedStage = (pipeline: Pipeline, step: PipelineStep, pipeWalk: PipeWalk) => {
  const { outcome } = step;
  const { walk } = pipeWalk;

  return Option.match(fedText(pipeline, step, pipeWalk), {
    onNone: () => {
      return outcome.stage;
    },
    onSome: (text) => {
      Array.forEach(outcome.after, (shell) => {
        walkDerived(walk, walk.reading.childShell(shell, Option.getOrElse(outcome.stage, Function.constant(NOTHING_GIVEN))), {
          place: `|${step.index}`,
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
 * which leaves those shells as they were, unless the walk's reading takes the last one to run in place.
 */
const walkPipe = (pipeline: Pipeline, shells: readonly Shell[], walk: Walk) => {
  const outcomes = Array.map(pipeline.commands, (command) => {
    return walkStage(command, shells, walk);
  });

  Array.forEach(shells, (shell, place) => {
    const reader = walk.reading.textReader(walkLookup(walk, shell), shell);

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

  const last = pipe(Array.takeRight(outcomes, 1), Array.flatten, Array.flatMap(Struct.get('after')));

  return settled(walk.reading.afterPipe(shells, last, walk));
};

/**
 * The stage of an outcome, where it has one.
 */
const stagesOf = ({ stage }: SimpleOutcome) => {
  return Option.toArray(stage);
};

/**
 * Emits what a simple command that is a pipeline of its own runs, from its outcome
 * in each shell it may run in, and gives the shells it leaves from any of them.
 */
const loneOutcome = (pipeline: Pipeline, outcomes: readonly SimpleOutcome[], walk: Walk): Outcome => {
  emitEach(walk, pipeline, Array.flatMap(outcomes, stagesOf));

  return {
    after: Array.flatMap(outcomes, Struct.get('after')),
    failed: Array.flatMap(outcomes, Struct.get('failed')),
    skipping: Array.flatMap(outcomes, Struct.get('skipping')),
    succeeded: Array.flatMap(outcomes, Struct.get('succeeded')),
  };
};

/**
 * Walks a pipeline: a lone command runs in the current shell, which its `cd` moves; several run as a pipe. One no shell
 * reaches is left out, and so is one that comes once the walk may not go on.
 */
const walkPipeline = (pipeline: Pipeline, shells: readonly Shell[], walk: Walk): Outcome => {
  const { commands } = pipeline;

  if (!Array.isReadonlyArrayNonEmpty(shells) || isSpent(walk.meter)) {
    return settled(shells);
  }

  if (!Predicate.isTupleOf(commands, 1)) {
    return walkPipe(pipeline, shells, walk);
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
 * Where a walk starts, and what it may cost.
 */
interface WalkStart {
  readonly location: Location;
  readonly meter: Meter;
}

/**
 * A walk under a reading that has found nothing yet.
 */
export const startedWalk = ({ location, meter }: WalkStart, reading: Reading): Walk => {
  return {
    derived: MutableList.make<DerivedScript>(),
    found: MutableList.make<Invocation>(),
    location,
    meter,
    partial: MutableRef.make(false),
    place: '',
    reading,
    redirected: MutableList.make<Placed<FileRedirection>>(),
    remote: false,
    segment: Option.none(),
    stages: MutableList.make<Placed<FoundStage>>(),
    stops: MutableList.make<ParseStop>(),
    told: new WeakSet(),
    walkPipeline,
    walkScript,
    wrappers: [],
  };
};

/**
 * Walks a parsed command line from `location` once under a reading: what it finds, and
 * the folders the line may leave the shell in. It throws where the line nests too deeply
 * for the call stack, and leaves out the rest once it reaches a bound of its meter.
 */
const walkLine = (script: Script, start: WalkStart, reading: Reading) => {
  const walk = startedWalk(start, reading);
  const { after } = walkScript(script, [makeShell(start.location)], walk);

  return {
    ends: Array.dedupe(Array.map(after, Struct.get('cwd'))),
    found: {
      derived: MutableList.toArray(walk.derived),
      invocations: MutableList.toArray(walk.found),
      partial: MutableRef.get(walk.partial),
      redirections: Array.map(MutableList.toArray(walk.redirected), Struct.get('value')),
      stops: MutableList.toArray(walk.stops),
    },
  };
};

/**
 * Walks a parsed command line from `location` once, collecting the commands it would run, the files it redirects and
 * the scripts its wrappers run, parsed again: what `invocations` and `fileRedirections` give, the derived scripts, for
 * a caller that reads their syntax trees too (a guard scanning every script a line runs for text bash evaluates), and
 * the folder the line leaves the shell in. It reads the line as it is written, every part of it run
 * (`WRITTEN_READING`), and throws where the line exceeds a limit (`engineLimit`), as every walk does. A walk given a
 * `meter` stops at its bounds: what it gives is then only a part, which the meter tells (`limitReached`), not the walk.
 */
export const commandLineWalk = (script: Script, location: Location, meter: Meter = unboundedMeter()): CommandLineWalk => {
  const { ends, found } = walkLine(
    script,
    {
      location,
      meter,
    },
    WRITTEN_READING,
  );

  return {
    ...found,
    end: Option.flatten(Array.head(ends)),
  };
};

/**
 * Walks a parsed command line from `location` through the shells it may leave (`POSSIBLE_READING`), for a guard that
 * must not miss a command: a command is given once for each shell it may run in, and `ends` holds the folders the line
 * may leave the shell in. A guard judges it beside `commandLineWalk`, never in its place, so that following more of the
 * shell can only add to what it finds. It throws, and stops at the bounds of a `meter`, as `commandLineWalk` does; a
 * script nested in scripts multiplies by sixteen a level, so a caller gives it one.
 */
export const possibleWalk = (script: Script, location: Location, meter: Meter = unboundedMeter()): PossibleWalk => {
  const { ends, found } = walkLine(
    script,
    {
      location,
      meter,
    },
    POSSIBLE_READING,
  );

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
 * commands that all run as commands of their own is one `PipedCommand`. It throws as `commandLineWalk` does.
 */
export const invocations = (script: Script, location: Location): readonly Invocation[] => {
  return commandLineWalk(script, location).invocations;
};

/**
 * The file redirections of a parsed command line, in the order they appear, each with the file it names from the folder
 * its command runs in, followed from `location` as `invocations` follows it: those of simple commands (a redirection
 * without a command too), of compound commands, of substitutions and of the scripts of `sh -c`, `eval` and the like.
 * Heredocs and here-strings open no file and are left out. It throws as `commandLineWalk` does.
 */
export const fileRedirections = (script: Script, location: Location): readonly FileRedirection[] => {
  return commandLineWalk(script, location).redirections;
};
