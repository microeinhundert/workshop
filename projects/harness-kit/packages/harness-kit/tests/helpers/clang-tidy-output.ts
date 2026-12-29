import { unindent } from '@microeinhundert/effect-kit';

/*
 * What clang-tidy 23.1.7 printed, on standard output where a constant does not say otherwise, verbatim. Each constant
 * names its recording, whose sources and command are under that heading in
 * projects/harness-kit/docs/research/linter-commands.md#recorded-output-of-clang-tidy.
 */

/**
 * "An empty compile database", which exits with 0: what it printed
 * on standard error, `<root>` standing for the project's folder.
 */
export const NO_COMPILE_COMMANDS = unindent`
  Skipping <root>/src/first.cpp. Compile command not found.
  Skipping <root>/src/second.cpp. Compile command not found.
`;

/**
 * The finding of the header, as the first two recordings print it.
 */
const HEADER_FINDING = unindent`
  include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      4 |   return 0;
        |          ^
        |          nullptr
`;

/**
 * The finding of the second source.
 */
const SOURCE_FINDING = unindent`
  src/second.cpp:4:14: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      4 |   int *own = 0;
        |              ^
        |              nullptr
`;

/**
 * "Two sources in one invocation": each finding once.
 */
export const ONE_INVOCATION = `${HEADER_FINDING}\n${SOURCE_FINDING}`;

/**
 * "The same sources in two invocations": the header's finding once for each.
 */
export const TWO_INVOCATIONS = `${HEADER_FINDING}\n${HEADER_FINDING}\n${SOURCE_FINDING}`;

/**
 * "A header reached by two relative paths": one invocation that prints one finding twice.
 */
export const TWO_PATHS = unindent`
  src/../include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      4 |   return 0;
        |          ^
        |          nullptr
  src/../include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      4 |   return 0;
        |          ^
        |          nullptr
`;

/**
 * The one finding of {@link TWO_PATHS}.
 */
export const TWO_PATHS_ONCE = unindent`
  src/../include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
      4 |   return 0;
        |          ^
        |          nullptr
`;

/**
 * "Notes and aliases", both sources in one invocation: a finding with its notes, and one that two checks report.
 */
export const NOTES_ONE_INVOCATION = unindent`
  include/shared.h:8:14: error: Division by zero [clang-analyzer-core.DivideZero,-warnings-as-errors]
      8 |     return n / d;
        |              ^
  src/first.cpp:3:22: note: Calling 'divide'
      3 | int first() { return divide(5); }
        |                      ^~~~~~~~~
  include/shared.h:6:3: note: 'd' initialized to 0
      6 |   int d = ZERO;
        |   ^~~~~
  include/shared.h:7:7: note: 'n' is > 3
      7 |   if (n > 3)
        |       ^
  include/shared.h:7:3: note: Taking true branch
      7 |   if (n > 3)
        |   ^
  include/shared.h:8:14: note: Division by zero
      8 |     return n / d;
        |            ~~^~~
  src/first.cpp:3:29: error: 5 is a magic number; consider replacing it with a named constant [cppcoreguidelines-avoid-magic-numbers,readability-magic-numbers,-warnings-as-errors]
      3 | int first() { return divide(5); }
        |                             ^
  src/second.cpp:3:30: error: 6 is a magic number; consider replacing it with a named constant [cppcoreguidelines-avoid-magic-numbers,readability-magic-numbers,-warnings-as-errors]
      3 | int second() { return divide(6); }
        |                              ^
`;

/**
 * "Notes and aliases", the second source in an invocation of its own: the division again, its first note another one.
 */
export const NOTES_SECOND_INVOCATION = unindent`
  include/shared.h:8:14: error: Division by zero [clang-analyzer-core.DivideZero,-warnings-as-errors]
      8 |     return n / d;
        |              ^
  src/second.cpp:3:23: note: Calling 'divide'
      3 | int second() { return divide(6); }
        |                       ^~~~~~~~~
  include/shared.h:6:3: note: 'd' initialized to 0
      6 |   int d = ZERO;
        |   ^~~~~
  include/shared.h:7:7: note: 'n' is > 3
      7 |   if (n > 3)
        |       ^
  include/shared.h:7:3: note: Taking true branch
      7 |   if (n > 3)
        |   ^
  include/shared.h:8:14: note: Division by zero
      8 |     return n / d;
        |            ~~^~~
  src/second.cpp:3:30: error: 6 is a magic number; consider replacing it with a named constant [cppcoreguidelines-avoid-magic-numbers,readability-magic-numbers,-warnings-as-errors]
      3 | int second() { return divide(6); }
        |                              ^
`;
