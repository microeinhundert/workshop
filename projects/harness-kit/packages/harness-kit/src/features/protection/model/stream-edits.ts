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
 * The options of `sed` that give its script or its script file; without one its first operand is the script.
 */
export const SED_SCRIPT_OPTIONS = ['-e', '-f', '--expression', '--file'];

/**
 * How the arguments of `sed` read: its script or script file takes a value (`-nes/a/b/p`), and only the own word of
 * `-i` and the BSD `-I` carries their backup suffix (`-ni.bak`). The `-l` of GNU takes a line length and that of BSD
 * takes none, so the next word is never read as its value: one read so could be the `-i` that edits in place.
 */
export const SED_GRAMMAR = argumentGrammar([...SED_SCRIPT_OPTIONS, '--line-length'], {
  attached: true,
  clusters: true,
  ownValue: /^(?:l\d+|[iI].*)/u,
});

/**
 * `sed`, which edits in place with `-i` (`-i.bak`, `-ni`), `--in-place` or the `-I` of BSD, wherever the option stands
 * among its files.
 */
const SED: StreamEditor = {
  filters: Function.constTrue,
  grammar: SED_GRAMMAR,
  inPlace: ({ name }) => {
    return Array.contains(['-i', '-I'], name) || pipe(name, String.startsWith('--in-place'));
  },
};

/**
 * What sets an interpreter that may run as a stream editor apart from another.
 */
interface Interpreter {
  /**
   * The options that run its program over each line of its input.
   */
  readonly loopOptions: readonly string[];
  /**
   * Its options whose value only their own word carries, as `ownValue` of an `ArgumentGrammar` holds them.
   */
  readonly ownValue: RegExp;
  readonly valueOptions: readonly string[];
}

/**
 * An interpreter that edits in place with `-i` (`-pi`, `-i.bak`) and is a filter with one of its loop options. With
 * none it runs a program of its own, which may write any file. The first operand is its script, and the words after it
 * are the script's.
 */
const interpreter = ({ loopOptions, ownValue, valueOptions }: Interpreter): StreamEditor => {
  return {
    filters: Array.some(({ name }) => {
      return Array.contains(loopOptions, name);
    }),
    grammar: argumentGrammar(valueOptions, {
      attached: true,
      clusters: true,
      ownValue,
      stopsAtOperand: true,
    }),
    inPlace: ({ name }) => {
      return name === '-i';
    },
  };
};

/**
 * `perl`, whose `-a` and `-F` turn its loop on by themselves. Its own words carry a hexadecimal record separator that
 * ends the word (`-0xFF`), the Unicode and debugging flags (`-CSD`, `-Dx`), a debugger (`-d:Trace`, `-dt:Trace`), a
 * backup suffix (`-i.bak`), a setting (`-V:version`) and a folder (`-xsrc`), as `Perl_moreswitches` in its `perl.c`
 * reads them.
 */
const PERL = interpreter({
  loopOptions: ['-F', '-a', '-n', '-p'],
  ownValue: /^(?:0x[\dA-Fa-f]+$|[CDix].*|V:.*|dt?[:=].*)/u,
  valueOptions: ['-E', '-F', '-I', '-M', '-e', '-m'],
});

/**
 * `ruby`, whose `-a` and `-F` leave its loop off. Its own words carry a one-letter encoding (`-Kn`), a warning
 * (`-W:no-deprecated`), a backup suffix (`-i.bak`) and a folder (`-xsrc`), as `proc_options` in its `ruby.c` reads
 * them.
 */
const RUBY = interpreter({
  loopOptions: ['-n', '-p'],
  ownValue: /^(?:K.|W:.*|[ix].*)/u,
  valueOptions: ['-C', '-E', '-F', '-I', '-X', '-e', '-r'],
});

/**
 * The programs that may run as a stream editor, by their name without a folder.
 */
const STREAM_EDITORS = LookupTable.make<'awk' | 'gawk' | 'gsed' | 'mawk' | 'nawk' | 'perl' | 'ruby' | 'sed', StreamEditor>({
  awk: AWK,
  gawk: AWK,
  gsed: SED,
  mawk: AWK,
  nawk: AWK,
  perl: PERL,
  ruby: RUBY,
  sed: SED,
});

/**
 * Whether a program, by its name without a folder, edits files in place or only filters them, as its arguments say;
 * none for a program that is no stream editor, and for `perl` and `ruby` where they run a program of their own. A file
 * the program's text itself names (the `w` of `sed`, a `print > "file"` of `awk`) is not read.
 */
export const streamEdit = (program: string, args: readonly string[]): Option.Option<StreamEdit> => {
  return Option.flatMap(STREAM_EDITORS.lookup(program), ({ filters, grammar, inPlace }) => {
    const { options } = readArguments(args, grammar);

    if (Array.some(options, inPlace)) {
      return Option.some('in-place');
    }

    if (filters(options)) {
      return Option.some('filter');
    }

    return Option.none();
  });
};
