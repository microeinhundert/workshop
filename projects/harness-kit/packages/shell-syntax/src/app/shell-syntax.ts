/**
 * `@microeinhundert/harness-kit-shell-syntax`: the parser, its syntax tree and the commands a line would run, each
 * module named once.
 */
export { type ArgumentGrammar, argumentGrammar, optionsNamed, type ParsedArguments, type ParsedOption, readArguments } from '#src/features/invocation/model/argument-reading.ts';

export type { CertainCommand, CertainStart, CertainWalk, CertainWord } from '#src/features/invocation/model/certain-findings.ts';

export { certainWalk } from '#src/features/invocation/model/certain-walk.ts';

export { displayCommand, requireCommandLine } from '#src/features/invocation/model/command-rendering.ts';

export { type CommandLineWalk, type DerivedScript, type FileRedirection, type Invocation, type Location, type PossibleWalk, type WalkedWord, Wrapper } from '#src/features/invocation/model/invocation.ts';

export { commandLineWalk, fileRedirections, invocations, possibleWalk } from '#src/features/invocation/model/invocations.ts';

export { liveText } from '#src/features/invocation/model/live-text.ts';

export { normalizePath } from '#src/features/invocation/model/path-resolution.ts';

export { isParallelSource } from '#src/features/invocation/model/prefix-wrappers.ts';

export type { Unwrapped } from '#src/features/invocation/model/unwrapped.ts';

export { programName, type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';

export { SHELLS, unwrap } from '#src/features/invocation/model/wrappers.ts';

export { parse, type ParseOptions } from '#src/features/parser/model/parse.ts';

export { Parsed, ParseResult, ParseStop, Partial, SyntaxFailure } from '#src/features/syntax/model/parse-result.ts';

export { Span } from '#src/features/syntax/model/span.ts';

export {
  AndOr,
  AnyRedirection,
  Arithmetic,
  ArithmeticCommand,
  ArithmeticFor,
  ArithmeticPart,
  ArrayValue,
  Assignment,
  Branch,
  Case,
  CaseArm,
  Command,
  CommandSubstitution,
  DoubleQuoted,
  DoubleQuotedPart,
  For,
  FunctionDefinition,
  Group,
  Heredoc,
  HereString,
  If,
  Loop,
  Parameter,
  Pipeline,
  ProcessSubstitution,
  Redirection,
  Script,
  SimpleCommand,
  Statement,
  Subshell,
  Word,
  WordPart,
} from '#src/features/syntax/model/syntax-tree.ts';

export { engineLimit, thrownProblem } from '#src/features/syntax/model/thrown-error.ts';

export { allPipelines, commandWords, nestedScripts, redirectionWords, wordScripts } from '#src/features/syntax/model/traverse.ts';

export { holdsExpansion, isExpandedWord } from '#src/features/syntax/model/word-expansion.ts';

export { AnsiCQuoted, Escaped, Literal, SingleQuoted } from '#src/features/syntax/model/word-parts.ts';

export { wordText } from '#src/features/syntax/model/word-text.ts';

export { type LimitReached, limitReached, makeMeter, type Meter, spend, unboundedMeter } from '#src/features/syntax/model/work-meter.ts';
