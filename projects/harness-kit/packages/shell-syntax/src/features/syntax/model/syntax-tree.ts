import { Schema } from 'effect';

import { Span } from '#src/features/syntax/model/span.ts';
import { AnsiCQuoted, Escaped, Literal, SingleQuoted } from '#src/features/syntax/model/word-parts.ts';

/**
 * A command substitution, `$(…)` or a backtick pair, with the script it runs and its source text.
 */
export class CommandSubstitution extends Schema.TaggedClass<
  CommandSubstitution,
  {
    readonly brand: unique symbol;
  }
>()('CommandSubstitution', {
  backtick: Schema.Boolean,
  script: Schema.suspend((): Schema.Codec<Script, unknown> => {
    return Script;
  }),
  span: Span,
  text: Schema.String,
}) {}

/**
 * A process substitution, `<(…)` (the command's output read as a file) or `>(…)` (written as one), with the script it
 * runs and its source text.
 */
export class ProcessSubstitution extends Schema.TaggedClass<
  ProcessSubstitution,
  {
    readonly brand: unique symbol;
  }
>()('ProcessSubstitution', {
  direction: Schema.Literals(['input', 'output']),
  script: Schema.suspend((): Schema.Codec<Script, unknown> => {
    return Script;
  }),
  span: Span,
  text: Schema.String,
}) {}

/**
 * A parameter expansion (`$HOME`, `${HOME}`, `${name:-default}`, `$1`, `$?`): the variable it reads, its source text,
 * and the parts of what follows the name inside the braces (a default, a subscript, an offset, a pattern), whose
 * expansions and substitutions the shell runs.
 */
export class Parameter extends Schema.TaggedClass<
  Parameter,
  {
    readonly brand: unique symbol;
  }
>()('Parameter', {
  name: Schema.String,
  parts: Schema.Array(
    Schema.suspend((): Schema.Codec<CommandSubstitution | Literal | Parameter, unknown> => {
      return ArithmeticPart;
    }),
  ),
  span: Span,
  text: Schema.String,
}) {}

/**
 * A part of an arithmetic expression: its text, or an expansion or substitution in it; the parts of an arithmetic
 * expansion nested in it stand in its place.
 */
export const ArithmeticPart = Schema.Union([Literal, Parameter, CommandSubstitution]);

/**
 * A part of an arithmetic expression.
 */
export type ArithmeticPart = typeof ArithmeticPart.Type;

/**
 * An arithmetic expansion (`$((1 + 2))`), or the arithmetic of an arithmetic command or a C-style `for` header
 * (`((i++))`): its source text, and its parts, the text between the expansions and substitutions it runs (`$i`, `$(…)`,
 * a backtick pair, those of a nested `$((…))`), which the shell runs before it computes.
 */
export class Arithmetic extends Schema.TaggedClass<
  Arithmetic,
  {
    readonly brand: unique symbol;
  }
>()('Arithmetic', {
  parts: Schema.Array(ArithmeticPart),
  span: Span,
  text: Schema.String,
}) {}

/**
 * A part of a double-quoted string: text, an escaped character or an expansion.
 */
export const DoubleQuotedPart = Schema.Union([Literal, Escaped, Parameter, Arithmetic, CommandSubstitution]);

/**
 * A part of a double-quoted string.
 */
export type DoubleQuotedPart = typeof DoubleQuotedPart.Type;

/**
 * Text in double quotes, in which expansions and substitutions still run; a translated string (`$"…"`) has a dollar
 * sign before it, which bash drops and zsh keeps as text.
 */
export class DoubleQuoted extends Schema.TaggedClass<
  DoubleQuoted,
  {
    readonly brand: unique symbol;
  }
>()('DoubleQuoted', {
  parts: Schema.Array(DoubleQuotedPart),
  span: Span,
  translated: Schema.Boolean,
}) {}

/**
 * The value of an array assignment (`x=(a "b c" [3]=d)`, `x+=(e)`, also an argument of `declare`, `local` or
 * `typeset`): its source text and its elements, each a word the shell expands as it expands a command's arguments; an
 * `[index]=` element keeps its index as text.
 */
export class ArrayValue extends Schema.TaggedClass<
  ArrayValue,
  {
    readonly brand: unique symbol;
  }
>()('ArrayValue', {
  elements: Schema.Array(
    Schema.suspend((): Schema.Codec<Word, unknown> => {
      return Word;
    }),
  ),
  span: Span,
  text: Schema.String,
}) {}

/**
 * A part of a word.
 */
export const WordPart = Schema.Union([Literal, Escaped, SingleQuoted, AnsiCQuoted, DoubleQuoted, Parameter, Arithmetic, CommandSubstitution, ProcessSubstitution, ArrayValue]);

/**
 * A part of a word.
 */
export type WordPart = typeof WordPart.Type;

/**
 * A word: the parts the shell joins into one argument, such as `"$HOME"/'x y'`.
 */
export class Word extends Schema.TaggedClass<
  Word,
  {
    readonly brand: unique symbol;
  }
>()('Word', {
  parts: Schema.Array(WordPart),
  span: Span,
}) {}

/**
 * A variable assignment, before a command (`CI=1 npm test`, for that command only) or alone (`X=1`, for the shell). An
 * element assignment (`a[0]=x`, `a[$i]+=y`) carries its subscript as a word of its own, which bash evaluates as
 * arithmetic for an indexed array and expands as text for an associative one.
 */
export class Assignment extends Schema.TaggedClass<
  Assignment,
  {
    readonly brand: unique symbol;
  }
>()('Assignment', {
  append: Schema.Boolean,
  name: Schema.String,
  span: Span,
  subscript: Schema.OptionFromNullOr(Word),
  value: Word,
}) {}

/**
 * A redirection of a file descriptor to or from a file: `> out`, `2>&1`, `< in`, `&>> log`.
 */
export class Redirection extends Schema.TaggedClass<
  Redirection,
  {
    readonly brand: unique symbol;
  }
>()('Redirection', {
  descriptor: Schema.OptionFromNullOr(Schema.Int),
  operator: Schema.Literals(['<', '>', '>>', '>|', '<>', '<&', '>&', '&>', '&>>']),
  span: Span,
  target: Word,
}) {}

/**
 * A heredoc (`<<EOF` or `<<-EOF`, which strips leading tabs) with its body, the body's parts and the span of the body
 * with its closing line. The shell expands the body of an unquoted opener like text in double quotes, so its parts hold
 * its expansions and substitutions; a quoted opener (`<<'EOF'`, `<<"EOF"`, `<<\EOF`) keeps its body as one literal. A
 * heredoc whose delimiter never arrives has no body and no parts: the lines after it are read as commands.
 */
export class Heredoc extends Schema.TaggedClass<
  Heredoc,
  {
    readonly brand: unique symbol;
  }
>()('Heredoc', {
  body: Schema.OptionFromNullOr(Schema.String),
  bodySpan: Schema.OptionFromNullOr(Span),
  delimiter: Schema.String,
  descriptor: Schema.OptionFromNullOr(Schema.Int),
  parts: Schema.Array(DoubleQuotedPart),
  quoted: Schema.Boolean,
  span: Span,
  stripTabs: Schema.Boolean,
}) {}

/**
 * A here-string (`<<< word`), the word given to the command as its input.
 */
export class HereString extends Schema.TaggedClass<
  HereString,
  {
    readonly brand: unique symbol;
  }
>()('HereString', {
  descriptor: Schema.OptionFromNullOr(Schema.Int),
  span: Span,
  word: Word,
}) {}

/**
 * A redirection of any kind.
 */
export const AnyRedirection = Schema.Union([Redirection, Heredoc, HereString]);

/**
 * A redirection of any kind.
 */
export type AnyRedirection = typeof AnyRedirection.Type;

/**
 * A simple command: the assignments before it, its words (the program and its arguments) and its redirections.
 */
export class SimpleCommand extends Schema.TaggedClass<
  SimpleCommand,
  {
    readonly brand: unique symbol;
  }
>()('SimpleCommand', {
  assignments: Schema.Array(Assignment),
  redirections: Schema.Array(AnyRedirection),
  span: Span,
  words: Schema.Array(Word),
}) {}

/**
 * The fields every compound command shares: its span and the redirections after it.
 */
const COMPOUND_FIELDS = {
  redirections: Schema.Array(AnyRedirection),
  span: Span,
};

/**
 * A script run by any compound command, suspended because a script holds compound commands.
 */
const NestedScript = Schema.suspend((): Schema.Codec<Script, unknown> => {
  return Script;
});

/**
 * A subshell, `( … )`: its folder changes and variables end with it.
 */
export class Subshell extends Schema.TaggedClass<
  Subshell,
  {
    readonly brand: unique symbol;
  }
>()('Subshell', {
  ...COMPOUND_FIELDS,
  body: NestedScript,
}) {}

/**
 * A group, `{ …; }`, run in the current shell.
 */
export class Group extends Schema.TaggedClass<
  Group,
  {
    readonly brand: unique symbol;
  }
>()('Group', {
  ...COMPOUND_FIELDS,
  body: NestedScript,
}) {}

/**
 * One `if` or `elif` branch: the condition and the body run when it holds.
 */
export class Branch extends Schema.TaggedClass<
  Branch,
  {
    readonly brand: unique symbol;
  }
>()('Branch', {
  body: NestedScript,
  condition: NestedScript,
}) {}

/**
 * An `if` command: its branches and the `else` body.
 */
export class If extends Schema.TaggedClass<
  If,
  {
    readonly brand: unique symbol;
  }
>()('If', {
  ...COMPOUND_FIELDS,
  branches: Schema.Array(Branch),
  otherwise: Schema.OptionFromNullOr(NestedScript),
}) {}

/**
 * A `while` or `until` loop.
 */
export class Loop extends Schema.TaggedClass<
  Loop,
  {
    readonly brand: unique symbol;
  }
>()('Loop', {
  ...COMPOUND_FIELDS,
  body: NestedScript,
  condition: NestedScript,
  keyword: Schema.Literals(['while', 'until']),
}) {}

/**
 * A `for` loop, or a `select` loop, which runs its body on the word the user picks from a menu of its words: its
 * keyword, its variable, the words after `in` (none without `in`, which loops over the arguments) and its body.
 */
export class For extends Schema.TaggedClass<
  For,
  {
    readonly brand: unique symbol;
  }
>()('For', {
  ...COMPOUND_FIELDS,
  body: NestedScript,
  items: Word.pipe(Schema.Array, Schema.OptionFromNullOr),
  keyword: Schema.Literals(['for', 'select']),
  variable: Schema.String,
}) {}

/**
 * A C-style `for` loop, `for ((init; test; step))`: its header, a word of one `Arithmetic` part, and its body.
 */
export class ArithmeticFor extends Schema.TaggedClass<
  ArithmeticFor,
  {
    readonly brand: unique symbol;
  }
>()('ArithmeticFor', {
  ...COMPOUND_FIELDS,
  body: NestedScript,
  header: Word,
}) {}

/**
 * An arithmetic command, `((…))`: its expression, a word of one `Arithmetic` part.
 */
export class ArithmeticCommand extends Schema.TaggedClass<
  ArithmeticCommand,
  {
    readonly brand: unique symbol;
  }
>()('ArithmeticCommand', {
  ...COMPOUND_FIELDS,
  expression: Word,
}) {}

/**
 * One arm of a `case` command: its patterns and its body.
 */
export class CaseArm extends Schema.TaggedClass<
  CaseArm,
  {
    readonly brand: unique symbol;
  }
>()('CaseArm', {
  body: NestedScript,
  patterns: Schema.Array(Word),
}) {}

/**
 * A `case` command: the word it matches and its arms.
 */
export class Case extends Schema.TaggedClass<
  Case,
  {
    readonly brand: unique symbol;
  }
>()('Case', {
  ...COMPOUND_FIELDS,
  arms: Schema.Array(CaseArm),
  subject: Word,
}) {}

/**
 * A function definition, `name() { …; }` or `function name { …; }`, with its body: a script of the one compound
 * command that follows the name.
 */
export class FunctionDefinition extends Schema.TaggedClass<
  FunctionDefinition,
  {
    readonly brand: unique symbol;
  }
>()('FunctionDefinition', {
  body: NestedScript,
  name: Schema.String,
  span: Span,
}) {}

/**
 * A command of any kind.
 */
export const Command = Schema.Union([SimpleCommand, Subshell, Group, If, Loop, For, ArithmeticFor, ArithmeticCommand, Case, FunctionDefinition]);

/**
 * A command of any kind.
 */
export type Command = typeof Command.Type;

/**
 * A pipeline: commands joined by `|` (or `|&`, which pipes standard error too), negated by a leading `!`.
 */
export class Pipeline extends Schema.TaggedClass<
  Pipeline,
  {
    readonly brand: unique symbol;
  }
>()('Pipeline', {
  commands: Schema.Array(Command),
  negated: Schema.Boolean,
  pipes: Schema.Array(Schema.Literals(['|', '|&'])),
  span: Span,
}) {}

/**
 * Pipelines joined by `&&` and `||`, each run depending on how the one before it ended.
 */
export class AndOr extends Schema.TaggedClass<
  AndOr,
  {
    readonly brand: unique symbol;
  }
>()('AndOr', {
  operators: Schema.Array(Schema.Literals(['&&', '||'])),
  pipelines: Schema.Array(Pipeline),
  span: Span,
}) {}

/**
 * One statement of a script, run in the background when it ends with `&`.
 */
export class Statement extends Schema.TaggedClass<
  Statement,
  {
    readonly brand: unique symbol;
  }
>()('Statement', {
  background: Schema.Boolean,
  body: AndOr,
  span: Span,
}) {}

/**
 * A script: statements separated by `;`, `&` or newlines.
 */
export class Script extends Schema.TaggedClass<
  Script,
  {
    readonly brand: unique symbol;
  }
>()('Script', {
  span: Span,
  statements: Schema.Array(Statement),
}) {}
