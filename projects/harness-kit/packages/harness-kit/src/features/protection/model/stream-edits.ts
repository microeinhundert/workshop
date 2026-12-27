import { LookupTable } from '@microeinhundert/effect-kit';
import { type ArgumentGrammar, argumentGrammar, type ParsedOption, programName, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, type Predicate, String } from 'effect';

/**
 * How a stream editor treats the files it is given: it edits them in place, or it only reads them, or its standard
 * input, and writes what it makes of them to its standard output.
 */
type StreamEdit = 'filter' | 'in-place';

/**
 * A program that may run as a stream editor: how its arguments read, the option that makes it edit in place, and
 * whether its options make it a filter where none does.
 */
interface StreamEditor {
  readonly filters: Predicate.Predicate<readonly ParsedOption[]>;
  readonly grammar: ArgumentGrammar;
  readonly inPlace: Predicate.Predicate<ParsedOption>;
}

/**
 * The names of the awk library that edits in place, as `gawk -i` takes them.
 */
const AWK_IN_PLACE_LIBRARIES = ['inplace', 'inplace.awk'];

/**
 * `awk` and its kin, whose program always reads its input line by line; `gawk` edits in place with the library
 * `inplace` (`-i inplace`, `--include=inplace`).
 */
const AWK: StreamEditor = {
  filters: Function.constTrue,
  grammar: argumentGrammar(['-F', '-e', '-f', '-i', '-l', '-v', '--assign', '--field-separator', '--file', '--include', '--load', '--source'], {
    attached: true,
    clusters: true,
    stopsAtOperand: true,
  }),
  inPlace: ({ name, value }) => {
    return (
      Array.contains(['-i', '--include'], name) &&
      Option.exists(value, (library) => {
        return Array.contains(AWK_IN_PLACE_LIBRARIES, programName(library));
      })
    );
  },
};

/**
 * `sed`, which edits in place with `-i` (`-i.bak`, `-ni`), `--in-place` or the `-I` of BSD, wherever the option stands
 * among its files.
 */
const SED: StreamEditor = {
  filters: Function.constTrue,
  grammar: argumentGrammar(['-e', '-f', '--expression', '--file'], {
    attached: true,
    clusters: true,
  }),
  inPlace: ({ name }) => {
    return Array.contains(['-i', '-I'], name) || pipe(name, String.startsWith('--in-place'));
  },
};

/**
 * An interpreter that edits in place with `-i` (`-pi`, `-i.bak`) and is a filter with one of its loop options, which
 * run its program over each line of its input. With none it runs a program of its own, which may write any file. The
 * first operand is its script, and the words after it are the script's.
 */
const interpreter = (loopOptions: readonly string[], valueOptions: readonly string[]): StreamEditor => {
  return {
    filters: Array.some(({ name }) => {
      return Array.contains(loopOptions, name);
    }),
    grammar: argumentGrammar(valueOptions, {
      attached: true,
      clusters: true,
      stopsAtOperand: true,
    }),
    inPlace: ({ name }) => {
      return name === '-i';
    },
  };
};

/**
 * An option of `perl` or `ruby` that names a warning, a debugger or a setting after a colon (`-W:no-deprecated`,
 * `-d:Trace`, `-V:version`), whose letters are no options of their own.
 */
const NAMING_OPTION = /^-[VWd]:/u;

/**
 * The programs that may run as a stream editor, by their name without a folder. The `-a` and `-F` of `perl` turn its
 * loop on by themselves, those of `ruby` do not.
 */
const STREAM_EDITORS = LookupTable.make<'awk' | 'gawk' | 'gsed' | 'mawk' | 'nawk' | 'perl' | 'ruby' | 'sed', StreamEditor>({
  awk: AWK,
  gawk: AWK,
  gsed: SED,
  mawk: AWK,
  nawk: AWK,
  perl: interpreter(['-F', '-a', '-n', '-p'], ['-E', '-F', '-I', '-M', '-e', '-m']),
  ruby: interpreter(['-n', '-p'], ['-C', '-E', '-F', '-I', '-e', '-r']),
  sed: SED,
});

/**
 * Whether a program, by its name without a folder, edits files in place or only filters them, as its arguments say;
 * none for a program that is no stream editor, and for `perl` and `ruby` where they run a program of their own. A file
 * the program's text itself names (the `w` of `sed`, a `print > "file"` of `awk`) is not read.
 */
export const streamEdit = (program: string, args: readonly string[]): Option.Option<StreamEdit> => {
  return Option.flatMap(STREAM_EDITORS.lookup(program), ({ filters, grammar, inPlace }) => {
    const read = Array.filter(args, (arg) => {
      return !NAMING_OPTION.test(arg);
    });

    const { options } = readArguments(read, grammar);

    if (Array.some(options, inPlace)) {
      return Option.some('in-place');
    }

    if (filters(options)) {
      return Option.some('filter');
    }

    return Option.none();
  });
};
