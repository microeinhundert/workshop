import type { DoubleQuotedPart, FileRedirection, Script, WordPart } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, pipe, Record, RegExp, Result, String, Struct } from 'effect';

import { assignedValues, lineAssignments, referencedValues, type Variables } from '#src/features/protection/model/line-variables.ts';
import { writesFile } from '#src/shared/model/redirection-writes.ts';

/**
 * The quoting and substitution characters a substituted target drops, so the words its substitution prints and the
 * text around it read as one path (`"$(echo .cla)ude/x"` as `echo .claude/x`).
 */
const SUBSTITUTION_PUNCTUATION = /[$()`"'{}]/gu;

/**
 * A file a redirection writes whose path a command or process substitution builds, which the hook cannot tell: the
 * form that writes it and its target's text without {@link SUBSTITUTION_PUNCTUATION}, which a guard matches instead.
 */
export interface SubstitutedWrite {
  readonly form: string;
  /**
   * The target as written, with its expansions (`$f`, `$(git rev-parse --git-dir)`).
   */
  readonly target: string;
  readonly text: string;
}

/**
 * A redirection that writes a file, with the form that writes it.
 */
export interface WritingRedirection extends FileRedirection {
  readonly form: string;
}

/**
 * The redirections of a line's walk (`commandLineWalk`) that write a file (`writesFile`), each with the form that
 * writes it: in compound commands, substitutions and the scripts of `sh -c` too.
 */
export const writingRedirections = (redirections: readonly FileRedirection[]): readonly WritingRedirection[] => {
  return Array.filterMap(redirections, (found) => {
    if (!writesFile(found)) {
      return Result.failVoid;
    }

    return Result.succeed({
      ...found,
      form: `a ${found.redirection.operator} redirection`,
    });
  });
};

/**
 * Whether a word part expands to text the hook may not know: a parameter, arithmetic, a command or process
 * substitution or an array value, or one inside double quotes; every kind of part is named, so that a new one fails the
 * type check instead of reading as text.
 */
const isExpansion = (part: DoubleQuotedPart | WordPart): boolean => {
  return Match.value(part).pipe(
    Match.tag('DoubleQuoted', ({ parts }) => {
      return Array.some(parts, isExpansion);
    }),
    Match.tag('AnsiCQuoted', 'Escaped', 'Literal', 'SingleQuoted', Function.constFalse),
    Match.tag('Arithmetic', 'ArrayValue', 'CommandSubstitution', 'Parameter', 'ProcessSubstitution', Function.constTrue),
    Match.exhaustive,
  );
};

/**
 * A redirection target's text with each variable assigned from a substitution (`$d`, `${d}`) replaced by the source
 * text of the substitution, so the target reads as if the substitution were written in it.
 */
const withSubstitutedVariables = (target: string, variables: Variables) => {
  return Array.reduce(Record.toEntries(variables), target, (text, [name, value]) => {
    return pipe(text, String.replaceAll(new globalThis.RegExp(`\\$(?:\\{${RegExp.escape(name)}\\}|${RegExp.escape(name)}(?!\\w))`, 'gu'), value));
  });
};

/**
 * The text a guard matches for a write target that holds an expansion, which may name any of several paths: its text,
 * each variable assigned from a substitution written as that substitution, then the values it may take of every
 * variable it references, whatever operator follows the name, all without
 * {@link SUBSTITUTION_PUNCTUATION}. A guard refuses the write when that text names a protected path.
 */
export const candidateText = (target: string, { substituted, variables }: LineValues) => {
  return pipe([withSubstitutedVariables(target, substituted), ...referencedValues(target, variables)], Array.join(' '), String.replaceAll(SUBSTITUTION_PUNCTUATION, ''));
};

/**
 * What the variables of a command line may hold.
 */
export interface LineValues {
  /**
   * The source text of the values a substitution builds.
   */
  readonly substituted: Variables;
  /**
   * Every value the line assigns or its environment gives.
   */
  readonly variables: Variables;
}

/**
 * The values the variables of a script may hold, its environment's first and then its own assignments.
 */
export const lineValues = (script: Script, environment: Variables): LineValues => {
  const assignments = lineAssignments(script);

  return {
    substituted: assignedValues(Array.filter(assignments, Struct.get('substituted'))),
    variables: Struct.assign(environment, assignedValues(assignments)),
  };
};

/**
 * A write whose target holds an expansion, as written, with the form that writes it.
 */
export interface ExpandedWrite {
  readonly form: string;
  readonly target: string;
}

/**
 * The writing redirections of a script whose target holds an expansion (`> "$(echo .claude)/settings.json"`,
 * `> ${d:0}`), which the hook cannot resolve to one path.
 */
export const expandedRedirections = (redirections: readonly WritingRedirection[]): readonly ExpandedWrite[] => {
  return Array.filterMap(redirections, ({ form, redirection, target }) => {
    if (!Array.some(redirection.target.parts, isExpansion)) {
      return Result.failVoid;
    }

    return Result.succeed({
      form,
      target,
    });
  });
};
