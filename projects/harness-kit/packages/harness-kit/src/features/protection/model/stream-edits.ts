import { LookupTable } from '@microeinhundert/effect-kit';
import { type ArgumentGrammar, argumentGrammar, optionsNamed, type ParsedOption, programName, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, type Predicate, String } from 'effect';

/**
 * A program that may run as a stream editor: how its arguments read, the option that makes it edit in place, and
 * whether its options make it a filter where none does.
 */
interface StreamEditor {
  readonly filters: Predicate.Predicate<readonly ParsedOption[]>;
  readonly grammar: ArgumentGrammar;
  readonly inPlace: Predicate.Predicate<ParsedOption>;
  /**
   * Whether an operand after its program names a file.
   */
  readonly namesFile: Predicate.Predicate<string>;
  /**
   * The options that give its program, or the file that holds it; without one its first operand does.
   */
  readonly programOptions: readonly string[];
}

/**
 * The names of the awk library that edits in place, as `gawk -i` takes them.
 */
const AWK_IN_PLACE_LIBRARIES = ['inplace', 'inplace.awk'];

/**
 * A variable set among the files of `awk` (`n=1`).
 */
const AWK_ASSIGNMENT = /^[A-Z_a-z]\w*=/u;

/**
 * `awk` and its kin, whose program always reads its input line by line; `gawk` edits in place with the library
 * `inplace` (`-i inplace`, `--include=inplace`).
 */
const AWK: StreamEditor = {
  filters: Function.constTrue,
  grammar: argumentGrammar(['-E', '-F', '-e', '-f', '-i', '-l', '-v', '--assign', '--exec', '--field-separator', '--file', '--include', '--load', '--source'], {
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
  namesFile: (operand) => {
    return !AWK_ASSIGNMENT.test(operand);
  },
  programOptions: ['-E', '-e', '-f', '--exec', '--file', '--source'],
};

/**
 * The options of `sed` that give its script or its script file.
 */
const SED_SCRIPT_OPTIONS = ['-e', '-f', '--expression', '--file'];

/**
 * `sed`, which edits in place with `-i` (`-i.bak`, `-ni`), `--in-place` or the `-I` of BSD, wherever the option stands
 * among its files. Its script or script file takes a value (`-nes/a/b/p`), and only the own word of `-i` and `-I`
 * carries their backup suffix (`-ni.bak`). The `-l` of GNU takes a line length and that of BSD takes none, so the next
 * word is never read as its value: one read so could be the `-i` that edits in place.
 */
const SED: StreamEditor = {
  filters: Function.constTrue,
  grammar: argumentGrammar([...SED_SCRIPT_OPTIONS, '--line-length'], {
    attached: true,
    clusters: true,
    ownValue: /^(?:l\d+|[iI].*)/u,
  }),
  inPlace: ({ name }) => {
    return Array.contains(['-i', '-I'], name) || pipe(name, String.startsWith('--in-place'));
  },
  namesFile: Function.constTrue,
  programOptions: SED_SCRIPT_OPTIONS,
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
  /**
   * The options that give its program, as those of a {@link StreamEditor}.
   */
  readonly programOptions: readonly string[];
  readonly valueOptions: readonly string[];
}

/**
 * An interpreter that edits in place with `-i` (`-pi`, `-i.bak`) and is a filter with one of its loop options. With
 * none it runs a program of its own, which may write any file. The first operand is its script, and the words after it
 * are the script's.
 */
const interpreter = ({ loopOptions, ownValue, programOptions, valueOptions }: Interpreter): StreamEditor => {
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
    namesFile: Function.constTrue,
    programOptions,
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
  programOptions: ['-E', '-e'],
  valueOptions: ['-E', '-F', '-I', '-M', '-e', '-m'],
});

/**
 * `ruby`, whose `-a` and `-F` leave its loop off, and whose `-E` names an encoding, no program. Its own words carry a
 * one-letter encoding (`-Kn`), a warning (`-W:no-deprecated`), a backup suffix (`-i.bak`) and a folder (`-xsrc`), as
 * `proc_options` in its `ruby.c` reads them.
 */
const RUBY = interpreter({
  loopOptions: ['-n', '-p'],
  ownValue: /^(?:K.|W:.*|[ix].*)/u,
  programOptions: ['-e'],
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
 * Whether a program, by its name without a folder, only filters, as its arguments say: it reads files, or its standard
 * input, and writes what it makes of them to its standard output. Not one that edits in place, one that is no stream
 * editor, nor `perl` and `ruby` where they run a program of their own. A file the program's text itself names (the `w`
 * of `sed`, a `print > "file"` of `awk`) is not read.
 */
export const filtersOnly = (program: string, args: readonly string[]) => {
  return Option.exists(STREAM_EDITORS.lookup(program), ({ filters, grammar, inPlace }) => {
    const { options } = readArguments(args, grammar);

    return filters(options) && !Array.some(options, inPlace);
  });
};

/**
 * Whether a program, by its name without a folder, edits files in place and writes no other, as its arguments say: it
 * is a stream editor with its in-place option, whose files are those of {@link filesInPlace}. Not `perl` or `ruby`
 * where they run a program of their own (`perl -i fix.pl`). A file the program's text itself names is not read here
 * either.
 */
export const editsInPlaceOnly = (program: string, args: readonly string[]) => {
  return Option.exists(STREAM_EDITORS.lookup(program), ({ filters, grammar, inPlace }) => {
    const { options } = readArguments(args, grammar);

    if (!filters(options)) {
      return false;
    }

    return Array.some(options, inPlace);
  });
};

/**
 * The files a stream editor, by its name without a folder, edits in place: its operands, the first of them left out
 * where no option gives the program, since it is the program then or names its file. None for one that edits no file in
 * place; the empty suffix of BSD `sed -i ''` is no file either.
 */
export const filesInPlace = (program: string, args: readonly string[]): readonly string[] => {
  return Option.match(STREAM_EDITORS.lookup(program), {
    onNone: Array.empty<string>,
    onSome: ({ grammar, inPlace, namesFile, programOptions }) => {
      const { operands, options } = readArguments(args, grammar);

      if (!Array.some(options, inPlace)) {
        return [];
      }

      const programs = Array.isReadonlyArrayNonEmpty(optionsNamed(options, programOptions)) ? 0 : 1;

      return pipe(operands, Array.filter(String.isNonEmpty), Array.drop(programs), Array.filter(namesFile));
    },
  });
};
