import { Array, Match, Option, pipe, type Predicate, Schema, String } from 'effect';

/**
 * One translation unit of the compile database UnrealBuildTool writes (`-Mode=GenerateClangDatabase`): the source file,
 * the command that compiles it (Xcode's clang with a response file, `clang++ @"<file>.rsp"`) and the folder it runs in
 * (the engine's `Engine/Source`, against which the response files and include folders are relative).
 */
const CompileCommand = Schema.Struct({
  command: Schema.String,
  directory: Schema.String,
  file: Schema.String,
});

/**
 * One translation unit of a compile database.
 */
export type CompileCommand = typeof CompileCommand.Type;

/**
 * The compile database UnrealBuildTool writes as `compile_commands.json`, as JSON text.
 */
export const CompileDatabase = Schema.fromJsonString(Schema.Array(CompileCommand));

/**
 * One translation unit as clang-tidy analyses it: the source file, the folder the command runs in and every argument
 * of the command, the response files spelled out and the flags the analysis cannot take dropped.
 */
const AnalysedCommand = Schema.Struct({
  arguments: Schema.Array(Schema.String),
  directory: Schema.String,
  file: Schema.String,
});

/**
 * One translation unit as clang-tidy analyses it.
 */
export type AnalysedCommand = typeof AnalysedCommand.Type;

/**
 * The compile database clang-tidy reads (`-p <folder>`), as JSON
 * text: the arguments form, so no argument is quoted again.
 */
export const AnalysisDatabase = Schema.fromJsonString(Schema.Array(AnalysedCommand));

/**
 * Whether a translation unit is one of the project's own C++ sources: a `.cpp` below the project's `Source/`, so the
 * engine's and the reflection tool's (`*.gen.cpp` below `Intermediate/`) stay out of the analysis.
 */
export const isProjectSource = (root: string): Predicate.Predicate<string> => {
  return (file) => {
    return String.startsWith(file, `${root}/Source/`) && String.endsWith(file, '.cpp');
  };
};

/**
 * The words of a command read so far: those ended, the word being read, and whether a quoted part of it is open.
 */
interface WordsRead {
  readonly current: string;
  readonly isQuoted: boolean;
  readonly words: readonly string[];
}

/**
 * The words read so far, with the word being read ended where it holds anything.
 */
const endWord = ({ current, words }: WordsRead) => {
  if (String.isEmpty(current)) {
    return words;
  }

  return Array.append(words, current);
};

/**
 * The words read once a character is added to the word being read.
 */
const appendCharacter = (read: WordsRead, character: string): WordsRead => {
  return {
    ...read,
    current: String.concat(read.current, character),
  };
};

/**
 * The words read once a space, a line break or a tab is read: it ends
 * the word being read, but inside quotes, where it belongs to the word.
 */
const readSpace = (read: WordsRead, space: string): WordsRead => {
  if (read.isQuoted) {
    return appendCharacter(read, space);
  }

  return {
    current: '',
    isQuoted: false,
    words: endWord(read),
  };
};

/**
 * The words read once one more character is read: a double quote opens or closes a quoted part and is dropped, a space
 * ends the word outside quotes, any other character is kept.
 */
const readCharacter = (read: WordsRead, character: string): WordsRead => {
  return Match.value(character).pipe(
    Match.when('"', (): WordsRead => {
      return {
        ...read,
        isQuoted: !read.isQuoted,
      };
    }),
    Match.whenOr(' ', '\n', '\r', '\t', (space) => {
      return readSpace(read, space);
    }),
    Match.orElse(() => {
      return appendCharacter(read, character);
    }),
  );
};

/**
 * The words of a command or of a response file, as the build tool writes them: split at spaces, line breaks and tabs
 * outside double quotes, the quotes dropped (`-I"Runtime/Core/Public"` is `-IRuntime/Core/Public`).
 */
export const commandWords = (text: string) => {
  const read = pipe(
    String.split(text, ''),
    Array.reduce<WordsRead, string>(
      {
        current: '',
        isQuoted: false,
        words: [],
      },
      readCharacter,
    ),
  );

  return endWord(read);
};

/**
 * Flags of the build's commands that the analysis drops, each for its reason: what only the build writes (`-c`,
 * `-pipe`, the dependency file of `-MD`), `-Werror`, which would turn the compiler's warnings into errors that stop the
 * analysis of a file (the build reports them), `-fdiagnostics-color`, whose colours would break the lines the lint
 * reads, and the precompiled header's, which the analysis builds none for.
 */
const DROPPED_FLAGS = ['-c', '-pipe', '-MD', '-Werror', '-fdiagnostics-color', '-fpch-validate-input-files-content', '-fpch-instantiate-templates'];

/**
 * Flags the analysis drops with the word after them: the object file (`-o`) and the dependency file (`-MF`) the build
 * writes, and the precompiled header it includes (`-include-pch`).
 */
const DROPPED_WITH_VALUE = ['-o', '-MF', '-include-pch'];

/**
 * The prefix of the dependency file's flag where the build joins it with its file (`-MF<file>`).
 */
const DEPENDENCY_FILE_PREFIX = '-MF';

/**
 * Options the build passes to the compiler's front end with `-Xclang` that
 * the analysis drops with the `-Xclang`: the precompiled header's time stamp.
 */
const DROPPED_FRONT_END_OPTIONS = ['-fno-pch-timestamp'];

/**
 * The flag that passes the next word to the compiler's front end.
 */
const FRONT_END = '-Xclang';

/**
 * The arguments kept so far, and what the last word asks of the next one.
 */
interface ArgumentsKept {
  /**
   * The last word was `-Xclang`: the next is a front-end option, kept or dropped with it.
   */
  readonly isFrontEndNext: boolean;
  readonly kept: readonly string[];
  /**
   * The last word was a flag of {@link DROPPED_WITH_VALUE}: the next is its value, dropped with it.
   */
  readonly skipsNext: boolean;
}

/**
 * Whether a word is the dependency file's flag joined with its file (`-MF<file>`).
 */
const isJoinedDependencyFile = (word: string) => {
  return String.startsWith(word, DEPENDENCY_FILE_PREFIX) && word !== DEPENDENCY_FILE_PREFIX;
};

/**
 * The dependency file a build's compile command (its response files spelled out) writes as it compiles: the word after
 * `-MF`, or the rest of the word it is joined with. None for a command that writes none.
 */
export const dependencyFileOf = (words: readonly string[]) => {
  return pipe(
    Array.findFirstIndex(words, String.startsWith(DEPENDENCY_FILE_PREFIX)),
    Option.flatMap((index) => {
      return Array.findFirst(Array.drop(words, index), (word) => {
        return word !== DEPENDENCY_FILE_PREFIX;
      });
    }),
    Option.map(String.replace(/^-MF/u, '')),
  );
};

/**
 * The flag that names a folder of system headers, joined with it or followed by it.
 */
const SYSTEM_HEADERS = '-isystem';

/**
 * A compiler's own headers (`<toolchain>/lib/clang/20/include`), which the build of the engine for Linux names among
 * the system's. They fit that compiler alone: clang-tidy, of a newer LLVM, stops at them, and finds its own by itself.
 */
const COMPILER_HEADERS = /\/lib\/clang\/\d+\/include$/u;

/**
 * The arguments without a `-isystem` at their end that waits for its folder.
 */
const withoutOpenSystemHeaders = (kept: readonly string[]): readonly string[] => {
  if (Option.contains(Array.last(kept), SYSTEM_HEADERS)) {
    return Array.dropRight(kept, 1);
  }

  return kept;
};

/**
 * Whether the analysis drops a word that stands alone.
 */
const isDroppedFlag = (word: string) => {
  return Array.contains(DROPPED_FLAGS, word) || isJoinedDependencyFile(word);
};

/**
 * The arguments kept so far with the given words appended, asking nothing of the next word.
 */
const keptWith = (state: ArgumentsKept, words: readonly string[]): ArgumentsKept => {
  return {
    isFrontEndNext: false,
    kept: Array.appendAll(state.kept, words),
    skipsNext: false,
  };
};

/**
 * The arguments kept once a front-end option is read after its `-Xclang`: kept with it, or dropped with it.
 */
const keepFrontEndOption = (state: ArgumentsKept, word: string) => {
  if (Array.contains(DROPPED_FRONT_END_OPTIONS, word)) {
    return keptWith(state, []);
  }

  return keptWith(state, [FRONT_END, word]);
};

/**
 * The arguments kept once a word that is neither a front-end option nor a dropped flag's value is read.
 */
const keepWord = (state: ArgumentsKept, word: string): ArgumentsKept => {
  if (word === FRONT_END) {
    return {
      ...keptWith(state, []),
      isFrontEndNext: true,
    };
  }

  if (Array.contains(DROPPED_WITH_VALUE, word)) {
    return {
      ...keptWith(state, []),
      skipsNext: true,
    };
  }

  if (isDroppedFlag(word)) {
    return keptWith(state, []);
  }

  if (COMPILER_HEADERS.test(word)) {
    return {
      ...state,
      kept: withoutOpenSystemHeaders(state.kept),
    };
  }

  return keptWith(state, [word]);
};

/**
 * The arguments kept once one more word of the command is read.
 */
const keepArgument = (state: ArgumentsKept, word: string): ArgumentsKept => {
  if (state.skipsNext) {
    return keptWith(state, []);
  }

  if (state.isFrontEndNext) {
    return keepFrontEndOption(state, word);
  }

  return keepWord(state, word);
};

/**
 * The arguments of a build's compile command (its response files spelled out, the compiler
 * itself left out) that clang-tidy analyses with: every flag that decides how the source
 * parses (includes, defines, language, standard, target, SDK), without the flags of
 * {@link DROPPED_FLAGS}, {@link DROPPED_WITH_VALUE} and {@link DROPPED_FRONT_END_OPTIONS},
 * and without the compiler's own headers ({@link COMPILER_HEADERS}).
 */
export const analysedArguments = (words: readonly string[]) => {
  return pipe(
    words,
    Array.reduce<ArgumentsKept, string>(
      {
        isFrontEndNext: false,
        kept: [],
        skipsNext: false,
      },
      keepArgument,
    ),
  ).kept;
};
