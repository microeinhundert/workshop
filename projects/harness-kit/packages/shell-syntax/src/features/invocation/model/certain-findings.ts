import { Array, Function, MutableList, MutableRef, Option, Order, pipe, type Predicate, Record, String, Struct } from 'effect';

import { type FileRedirection, type Location, type WalkedWord, Wrapper } from '#src/features/invocation/model/invocation.ts';
import { withoutMarks } from '#src/features/invocation/model/left-over-text.ts';
import { agreed } from '#src/features/invocation/model/possible-shells.ts';
import { leavesOptionValue } from '#src/features/invocation/model/prefix-wrappers.ts';
import type { FoundStage, Placed, Walk } from '#src/features/invocation/model/reading.ts';
import { makeShell, type Shell } from '#src/features/invocation/model/shell-state.ts';
import { programName } from '#src/features/invocation/model/word-value.ts';
import type { ParseStop } from '#src/features/syntax/model/parse-result.ts';

/**
 * Where a command line starts, as far as its caller knows: the folder it runs in, and the home folder of `~` and
 * `$HOME`.
 */
export interface CertainStart {
  readonly cwd: Option.Option<string>;
  readonly home: Option.Option<string>;
}

/**
 * A word of a command: what the line wrote, the quotes removed, and the argument the program gets, none where the line
 * does not tell.
 */
export interface CertainWord {
  readonly text: string;
  readonly value: Option.Option<string>;
}

/**
 * A command a line runs: its program and arguments, what it stands behind, outermost first, and the folder it runs in,
 * none where the line does not tell and on a remote host.
 */
export interface CertainCommand {
  readonly folder: Option.Option<string>;
  readonly words: readonly CertainWord[];
  readonly wrappers: readonly Wrapper[];
}

/**
 * What is certain of a line (`certainWalk`): the commands it runs and the files its redirections open, each once, and
 * whether a script it runs, here or on a remote host, could be read only in part, so that a command may be missing, and
 * why the parses of those scripts stopped, where one did before its end.
 */
export interface CertainWalk {
  readonly commands: readonly CertainCommand[];
  readonly partial: boolean;
  readonly redirections: readonly FileRedirection[];
  readonly stops: readonly ParseStop[];
}

/**
 * The environment of a line that starts with the given home folder. A walk reads the folder from its first shell
 * ({@link certainShell}), never from here.
 */
export const certainLocation = ({ home }: CertainStart): Location => {
  return {
    cwd: '/',
    environment: Record.getSomes({
      HOME: home,
    }),
  };
};

/**
 * The shell a line starts in.
 */
export const certainShell = (start: CertainStart): Shell => {
  return {
    ...makeShell(certainLocation(start)),
    cwd: start.cwd,
  };
};

/**
 * The wrappers that write each argument they read into the command they run, in place of a placeholder.
 */
const FILLING_WRAPPERS = ['parallel', 'xargs'];

/**
 * A placeholder in braces: `{}`, and those of `parallel` (`{.}`, `{/}`, `{1}`, `{= … =}`).
 */
const BRACED_PLACEHOLDER = /\{(?:[\d./#%+-]*\}|=)/u;

/**
 * An option of `xargs` that names a placeholder, behind others of its cluster, with the name where it is attached:
 * `-I`, `-I%`, `-0I`, `--replace=%`.
 */
const PLACEHOLDER_OPTION = /^(?:-[0oprtx]*[IJi]|--replace=)/u;

/**
 * The placeholder the options of a wrapper name, the last of them where they name several, as `xargs` takes them.
 */
const namedPlaceholder = (argv: readonly string[]) => {
  return Option.flatMap(
    Array.findLastIndex(argv, (word) => {
      return PLACEHOLDER_OPTION.test(word);
    }),
    (index) => {
      const attached = Option.map(Array.get(argv, index), String.replace(PLACEHOLDER_OPTION, ''));

      return pipe(
        attached,
        Option.filter(String.isNonEmpty),
        Option.orElse(() => {
          return Array.get(argv, index + 1);
        }),
      );
    },
  );
};

/**
 * Whether a word holds a placeholder of one of the wrappers it stands behind.
 */
const holdsPlaceholder = (wrappers: readonly Wrapper[]): Predicate.Predicate<string> => {
  const filling = Array.filter(wrappers, ({ argv }) => {
    return Option.exists(Array.head(argv), (program) => {
      return Array.contains(FILLING_WRAPPERS, programName(program));
    });
  });

  if (Array.isReadonlyArrayEmpty(filling)) {
    return Function.constFalse;
  }

  const named = Array.flatMap(filling, ({ argv }) => {
    return Option.toArray(namedPlaceholder(Array.drop(argv, 1)));
  });

  return (text) => {
    if (BRACED_PLACEHOLDER.test(text)) {
      return true;
    }

    return Array.some(named, (name) => {
      return String.includes(text, name);
    });
  };
};

/**
 * What a walk found at one place, from one shell or several.
 */
type FoundAt<Value> = readonly [Value, ...Value[]];

/**
 * A value every one of some findings gives, or none.
 */
const agreedOf = <Finding>([first, ...others]: FoundAt<Finding>, valueOf: (finding: Finding) => Option.Option<string>) => {
  return Array.reduce(Array.map(others, valueOf), valueOf(first), agreed);
};

/**
 * What the line wrote for the program and arguments of a stage: its last words, past those of its wrappers.
 */
const writtenWords = ({ stage }: FoundStage): readonly WalkedWord[] => {
  return Array.takeRight(stage.words, stage.argv.length);
};

/**
 * The words of a command found from several shells, by the words of the longest: one whose script reads another in
 * another shell (`sh -c "$X ls"`) may have more of them there. None is known on a remote host where it holds an
 * expansion, which reads a variable of that host, nor where a wrapper puts another in its place, nor behind a wrapper
 * whose own words may reach into the command's.
 */
const certainWords = (found: FoundAt<FoundStage>): readonly CertainWord[] => {
  const longest = Array.max(
    found,
    Order.mapInput(Order.Number, ({ stage }: FoundStage) => {
      return stage.argv.length;
    }),
  );

  const isReplaced = Array.some(longest.wrappers, leavesOptionValue) ? Function.constTrue : holdsPlaceholder(longest.wrappers);

  return Array.map(writtenWords(longest), ({ expands, text }, index) => {
    const readsRemote = longest.remote && expands;

    const value = agreedOf(found, ({ stage }) => {
      return Option.flatten(Array.get(stage.values, index));
    });

    return {
      text: withoutMarks(text),
      value: readsRemote || isReplaced(text) ? Option.none() : value,
    };
  });
};

/**
 * What a walk found, by its place: what every shell found there together.
 */
const byPlace = <Value>(found: MutableList.MutableList<Placed<Value>>): readonly FoundAt<Value>[] => {
  const groups = Record.values(Array.groupBy(MutableList.toArray(found), Struct.get('place')));

  return Array.map(groups, Array.map(Struct.get('value')));
};

/**
 * A wrapper with its words as the line wrote them, made once for all the commands that stand behind it.
 */
const shownWrapper = Function.memoize(({ argv, runs }: Wrapper) => {
  return Wrapper.make({
    argv: Array.map(argv, withoutMarks),
    runs,
  });
});

/**
 * What is certain of what a walk found from each of the shells a line may leave: each command and redirection once,
 * with what all that found it agree on.
 */
export const certainFindings = (walk: Walk): CertainWalk => {
  return {
    commands: Array.map(byPlace(walk.stages), (found): CertainCommand => {
      return {
        folder: agreedOf(found, ({ stage }) => {
          return stage.folder;
        }),
        words: certainWords(found),
        wrappers: Array.map(Array.headNonEmpty(found).wrappers, shownWrapper),
      };
    }),
    partial: MutableRef.get(walk.partial),
    redirections: Array.map(byPlace(walk.redirected), (found) => {
      const first = Array.headNonEmpty(found);

      return {
        ...first,
        path: agreedOf(found, Struct.get('path')),
        target: withoutMarks(first.target),
      };
    }),
    stops: MutableList.toArray(walk.stops),
  };
};
