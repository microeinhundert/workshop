import { givesReason } from '@microeinhundert/oxlint-config/suppression-comments';
import { Array, pipe, String } from 'effect';

import { saidText } from '#src/shared/model/said-text.ts';

/**
 * The line that says why a change to a public surface changes no page of the docs, as a refusal shows it.
 */
export const DOCS_REASON_LINE = 'No docs change: <reason>';

/**
 * That line as an author writes it, also as an item of a list or with a bold
 * marker, whose group is what stands in the place of the reason.
 */
const REASON_LINE = /^(?:[*+-] )?(?:no docs change:|\*\*no docs change:\*\*)(?<reason>.*)$/gimu;

/**
 * A placeholder as templates write it (`<reason>`), closed or not.
 */
const PLACEHOLDER = /<[^<>]*>?/gu;

/**
 * Words that give no reason by themselves: those of the refusal, those
 * a template puts in the place of a reason, and those that fill a line.
 */
const EMPTY_WORDS = 'no page has to say anything new, your reason why goes here, fill in the reason, todo, tbd, none given, not applicable, n/a';

/**
 * Whether a text a person or an agent wrote (the description of a pull request, the message
 * of a commit) says on a line of its own why no doc changes. The reason has two words or more
 * that say more than the line itself. A line in a comment, in code or in a quote is none.
 */
export const statesDocsReason = (text: string): boolean => {
  const lines = pipe(saidText(text), String.matchAll(REASON_LINE), Array.fromIterable);

  return Array.some(lines, ({ groups }) => {
    const reason = String.replaceAll(groups?.reason ?? '', PLACEHOLDER, '');

    return givesReason(reason, `${DOCS_REASON_LINE} ${EMPTY_WORDS}`);
  });
};
