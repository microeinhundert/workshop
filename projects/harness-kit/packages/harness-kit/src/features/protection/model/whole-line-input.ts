import type { CommandLineWalk, Invocation, Location, Script } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, type Predicate } from 'effect';

import { type FeedingPlaces, feedingPlaces, feedsByPipe, feedsBySubstitution, lineCommands, mayFeed, mayFeedUnnamed } from '#src/features/protection/model/feeding-places.ts';
import { transformedStages } from '#src/features/protection/model/pass-through.ts';
import { echoedText, type InterpreterInput } from '#src/features/protection/model/piped-input.ts';
import { hasSuppliedReader, invocationInput, mergedInput, readerSegments } from '#src/features/protection/model/reader-inputs.ts';
import { feedingStages, operandInput, redirectedInput, stagesOf } from '#src/features/protection/model/redirected-input.ts';

/**
 * A command line as the guards read it: its top-level script, that and the scripts the walk derived from text, the walk
 * and where the line starts.
 */
export interface Line {
  readonly location: Location;
  readonly script: Script;
  readonly scripts: readonly Script[];
  readonly walk: CommandLineWalk;
}

/**
 * The commands of a line that may feed an interpreter that reads its code from its input, with where they lie and
 * whether a program supplies one (`xargs`, a `coproc`), which any command of the line may then feed.
 */
interface Feeders {
  readonly feeding: readonly Invocation[];
  readonly location: Location;
  readonly supplied: boolean;
  readonly where: FeedingPlaces;
}

/**
 * The stages of the feeding commands that the given place test lets feed an interpreter, all of them when a program
 * supplies one.
 */
const stagesFeeding = ({ feeding, location, supplied }: Feeders, feeds: Predicate.Predicate<Invocation>) => {
  return feedingStages(
    Array.filter(feeding, (invocation) => {
      return supplied || feeds(invocation);
    }),
    location,
  );
};

/**
 * What the feeding commands of a line hand an interpreter: the file operands of their stages, those of the stages whose
 * operands the guards cannot name, and the stages before an interpreter in a pipe that may turn text into other code.
 */
const feedersInput = (feeders: Feeders): InterpreterInput => {
  const { feeding, location, where } = feeders;

  return mergedInput([
    operandInput(
      feedingStages(feeding, location),
      stagesFeeding(feeders, (invocation) => {
        return mayFeedUnnamed(where, invocation);
      }),
      location,
    ),
    {
      files: [],
      text: [],
      unresolved: transformedStages(
        stagesFeeding(feeders, (invocation) => {
          return feedsByPipe(where, invocation) || feedsBySubstitution(where, invocation);
        }),
      ),
    },
  ]);
};

/**
 * Everything the line could feed an interpreter: the text of every heredoc and here-string, the arguments of every
 * `echo` and `printf` command, the files of every `<` redirection, and the file operands of the commands that may feed
 * one (`mayFeed`) and of those before it in its own pipe, at any depth, in derived scripts and process substitutions
 * too. The files another command of the line names (`wc -l notes.md` after a group) are no input of any interpreter and
 * are left out, unless a program supplies an interpreter (`xargs`, a `coproc`, whose input any command of the line may
 * write): then every command of the line may feed it.
 */
export const wholeLineInput = ({ location, script, scripts, walk }: Line): InterpreterInput => {
  const where = feedingPlaces(script, readerSegments(walk, location));
  const supplied = hasSuppliedReader(walk, location);

  const feeding = Array.filter(walk.invocations, (invocation) => {
    return supplied || mayFeed(where, invocation);
  });

  return mergedInput([
    redirectedInput(lineCommands(scripts), walk, location),
    feedersInput({
      feeding,
      location,
      supplied,
      where,
    }),
    {
      files: [],
      text: Array.flatMap(stagesOf(walk.invocations), echoedText),
      unresolved: [],
    },
    ...Array.map(walk.invocations, (invocation) => {
      return invocationInput(invocation, location);
    }),
  ]);
};
