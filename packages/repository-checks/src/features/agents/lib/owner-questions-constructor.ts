import { checkConstructor, NoOptionsSchema, type TextFile } from '@microeinhundert/workspace-checks';
import { Array, Effect, pipe, String } from 'effect';

import { instructionFiles, isSkillFile } from '#src/features/agents/lib/instruction-files.ts';
import { instructionSentences } from '#src/features/agents/lib/instruction-sentences.ts';

/**
 * How to send an agent to the owner.
 */
const FIX = 'Say which issue carries it: a question on the ticket, or a `ready-for-human` issue for a step only the owner can take (docs/agents/issue-tracker.md).';

/**
 * An instruction to turn to the owner: the verb opens the sentence, or follows a comma or a word that joins clauses, so
 * a sentence that describes the asking or forbids it does not match.
 */
const TURNS_TO_OWNER = /(?:^|,\s|\b(?:and|else|first|or|so|then)\s)(?:ask|give|hand|inform|remind|show|tell)\s(?:the\s)?(?:maintainer|owner)\b/iu;

/**
 * The same instruction with the user, the word of a skill for the person who runs the agent. Any other instruction file
 * means the user of an interface by it.
 */
const TURNS_TO_USER = /(?:^|,\s|\b(?:and|else|first|or|so|then)\s)(?:ask|give|hand|inform|remind|show|tell)\s(?:the\s)?user\b/iu;

/**
 * What the owner hears about: an issue in it is the matter and not what carries it. It starts after the instruction, at
 * "about" or at the word that opens a clause (the "that" of "on that issue" opens none), and ends at a comma before a
 * preposition or a joining word, or with the pronoun of "about it on the ticket".
 *
 * A clause after a comma and "and" may go on with the matter ("that the tests pass, and the change is noted on the
 * issue") or give the next instruction. No rule of form tells the two apart, so it is read as the next instruction.
 */
const MATTER =
  /\b(?=(?:about|how|if|that|what|whether|which|who|why)\b)(?<!\b(?:in|on|through)\s)(?<=\b(?:ask|give|hand|inform|remind|show|tell)\s(?:the\s)?(?:maintainer|owner|user)\b.*)(?:about\s(?:it|that|them|this)(?=\s(?:in|on|through)\b)|(?:(?!,\s(?:and|in|on|or|so|then|through)\s).)*)/giu;

/**
 * The words that make an issue carry what the owner hears: it is on the issue or in a comment, or an issue is opened
 * for them. "A comment on the issue" is written there, while "the comment on the issue" is a thing the owner is shown,
 * as "the `ready-for-human` issues" are.
 */
const CARRIED_BY_ISSUE =
  /(?<!\b(?:its|that|the|their|this|your)\s(?:[\w-]+\s)?(?:comments?|questions?)\s)\b(?:in|on|through)\s(?:an?|its|one|that|the|their|this|your)\s(?:[\w-]+\s)?(?:comment|issue|ticket)\b|\b(?:an?|another|one)\s(?:ready-for-human\s(?:issue|ticket)\b|(?:issue|ticket)\sassigned\sto\s(?:the\s)?(?:maintainer|owner|them|user)\b)/iu;

/**
 * Whether a sentence names the issue that carries what it tells the owner.
 */
const isCarriedByIssue = (sentence: string): boolean => {
  return CARRIED_BY_ISSUE.test(pipe(sentence, String.replaceAll(MATTER, '')));
};

/**
 * Whether a sentence of a file sends an agent to the owner without naming the issue that carries it.
 */
const isChat = (path: string, sentence: string): boolean => {
  if (isCarriedByIssue(sentence)) {
    return false;
  }

  if (TURNS_TO_OWNER.test(sentence)) {
    return true;
  }

  return isSkillFile(path) && TURNS_TO_USER.test(sentence);
};

/**
 * The findings of one instruction file.
 */
const fileFindings = ({ path, text }: TextFile) => {
  const chats = Array.filter(instructionSentences(text), ({ text: sentence }) => {
    return isChat(path, sentence);
  });

  return Array.map(chats, ({ line, text: sentence }) => {
    return {
      fix: FIX,
      message: `Line ${line} of ${path} sends an agent to the owner without an issue: "${sentence}"`,
      subject: `${path}:${line}`,
    };
  });
};

/**
 * Builds the `owner-questions` Check: no instruction file tells an agent to ask, tell, show or give the owner something
 * in a sentence that names no issue to carry it, since the owner works through issues alone and reads no chat. In a
 * skill the user counts as the owner. It reports each such sentence by the file's path and the line number.
 */
export const OWNER_QUESTIONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(Array.flatMap(instructionFiles(context.files), fileFindings));
      },
    };
  },
  name: 'owner-questions',
  options: NoOptionsSchema,
});
