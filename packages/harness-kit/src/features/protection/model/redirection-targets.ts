import { type DoubleQuotedPart, type FileRedirection, fileRedirections, type Location, type Script, type WordPart } from '@studio/shell-syntax';
import { Array, pipe, Predicate, Result, String } from 'effect';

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
  readonly text: string;
}

/**
 * Whether a word part is a command or process substitution, or holds one inside double quotes.
 */
const isSubstitution = (part: DoubleQuotedPart | WordPart): boolean => {
  if (Predicate.isTagged(part, 'DoubleQuoted')) {
    return Array.some(part.parts, isSubstitution);
  }

  return Predicate.isTagged(part, 'CommandSubstitution') || Predicate.isTagged(part, 'ProcessSubstitution');
};

/**
 * A redirection that writes a file, with the form that writes it.
 */
export interface WritingRedirection extends FileRedirection {
  readonly form: string;
}

/**
 * The redirections of a script that write a file (`writesFile`), each with the form that writes it: in compound
 * commands, substitutions and the scripts of `sh -c` too.
 */
export const writingRedirections = (script: Script, location: Location): readonly WritingRedirection[] => {
  return Array.filterMap(fileRedirections(script, location), (found) => {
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
 * The writing redirections of a script whose target a substitution builds (`> "$(echo .claude)/settings.json"`).
 */
export const substitutedWrites = (redirections: readonly WritingRedirection[]): readonly SubstitutedWrite[] => {
  return Array.filterMap(redirections, ({ form, redirection, target }) => {
    if (!Array.some(redirection.target.parts, isSubstitution)) {
      return Result.failVoid;
    }

    return Result.succeed({
      form,
      text: pipe(target, String.replaceAll(SUBSTITUTION_PUNCTUATION, '')),
    });
  });
};
