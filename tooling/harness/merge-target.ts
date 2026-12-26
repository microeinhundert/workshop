// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says

import { DecisionSchema, type HookInput } from '@microeinhundert/harness-kit';
import { Array, Effect, Function, Option, String } from '@microeinhundert/harness-kit/effect';

import { ALLOW, BLANK, commandLine, firstCapture, matchesAny, SHELL_SYNTAX } from './bash-calls.ts';
import { printed } from './processes.ts';

/**
 * The repository whose pull requests the `merge-target` Policy answers for.
 */
const REPOSITORY = 'microeinhundert/workshop';

/**
 * What may stand between two words of a `gh` command, as a pattern's source: white space, and in front of it a flag and
 * the words behind it up to the command's end, since `gh` takes a flag and its value anywhere (`gh -R <repository> pr
 * merge`). It reads at most twenty words, so that the search's time grows with the line's length and not its square.
 */
const GH_GAP = `(?:${BLANK}+-\\S*(?:${BLANK}+[^\\s;&|]+){0,19})?\\s+`;

/**
 * A merge through `gh pr merge`, anywhere in a command line.
 */
const PR_MERGE = new RegExp(`\\bgh${GH_GAP}pr${GH_GAP}merge\\b`, 'u');

/**
 * A line up to its first `gh api`, as a pattern's source: the group and its repetition keep the match from trying a
 * later one. The first answers for the later ones, since all they see is behind it too, so each line is read once. Its
 * `\1` is its own group, so no group stands in front of it.
 */
const FIRST_GH_API = `(?=(.*?\\bgh(?=${GH_GAP}api\\b)))\\1`;

/**
 * Whether a pull request's `merge` endpoint stands further along the line, as a pattern's source.
 */
const MERGE_ENDPOINT = '(?=.*\\bpulls/[^\\n/]*/merge(?![\\w-]))';

/**
 * Whether a method, a field or an input stands further along the line, as a pattern's source: a call of the endpoint
 * with none of them only reads whether the pull request is merged.
 */
const WRITING_FLAG = '(?=.*\\s(?:-i*[XfF]|--(?:method|field|raw-field|input)))';

/**
 * A merge through `gh api`, on any line of a command.
 */
const API_MERGE = new RegExp(`^${FIRST_GH_API}${MERGE_ENDPOINT}${WRITING_FLAG}`, 'mu');

/**
 * Whether a command line merges a pull request anywhere in it, also behind another command.
 */
const mergesPullRequest = matchesAny([PR_MERGE, API_MERGE]);

/**
 * Quotes, backslashes and continued lines in the middle of a word, which the shell takes out of it (`mer"ge"`). In
 * front of `gh` and `pulls/` and behind `api` and `merge` they always end the word, so that a merge in a quoted script
 * (`sh -c"gh pr merge 5"`) is found too.
 */
const WITHIN_A_WORD = /(?<=[\w/-])(?<!\b(?:api|merge))(?:\\\n|["'\\])+(?=[\w/]|(?<!\n)-)(?!gh\b|pulls\/)/gu;

/**
 * Every other quote, backslash and continued line, and the white space after `gh`, line breaks included: each reads as
 * one blank.
 */
const BETWEEN_WORDS = /\\\n|["'\\]|(?<=\bgh)\s+/gu;

/**
 * A command line without its quoting, as the shell reads its words, so that a merge with a quoted word or over
 * continued lines is found; text that only quotes a merge is found with it.
 */
const withoutQuoting = Function.flow(String.replaceAll(WITHIN_A_WORD, ''), String.replaceAll(BETWEEN_WORDS, ' '));

/**
 * The help of the merge command as the whole line, which merges nothing.
 */
const MERGE_HELP = /^gh pr merge (?:--help|-h)$/u;

/**
 * The one flag a `gh api` merge may carry besides its method: how the pull request is merged.
 */
const MERGE_METHOD_FIELD = '(?:-f|-F|--field|--raw-field) merge_method=(?:squash|merge|rebase)';

/**
 * The whole command lines that merge a pull request whose target can be checked, each with the pull request's number
 * as its one capture: `gh pr merge <n>` with only the flags that say how to merge, and
 * `gh api -X PUT repos/<this repository>/pulls/<n>/merge` with at most the merge method. No `--repo`, no `--auto`, no
 * `--admin`, no branch name or URL in place of the number.
 */
const CHECKABLE_MERGES = [
  /^gh pr merge (\d+)(?: (?:--squash|--merge|--rebase|--delete-branch|-s|-m|-r|-d))*$/u,
  new RegExp(`^gh api (?:-X|--method) PUT repos/${REPOSITORY}/pulls/(\\d+)/merge(?: ${MERGE_METHOD_FIELD})?$`, 'u'),
  new RegExp(`^gh api repos/${REPOSITORY}/pulls/(\\d+)/merge (?:-X|--method) PUT(?: ${MERGE_METHOD_FIELD})?$`, 'u'),
];

/**
 * The number of the pull request a merge command line names, when the line is one checkable merge with no shell
 * syntax around it; none otherwise.
 */
const mergedPullRequest = (line: string) => {
  if (SHELL_SYNTAX.test(line)) {
    return Option.none<string>();
  }

  return Array.findFirst(CHECKABLE_MERGES, (pattern) => {
    return firstCapture(line, pattern);
  });
};

/**
 * What GitHub answers for a pull request's target, with the branch as its one capture: the marker keeps an error
 * message, which `gh` prints in place of the answer, from reading as a branch name.
 */
const BASE_BRANCH = /^base=(\S+)$/u;

/**
 * The branch GitHub says a pull request merges into; none when `gh` cannot be started, fails or answers anything else.
 * No answer needs no report of its own: the merge is refused for it, and the refusal says so.
 */
const baseBranch = (number: string) => {
  // oxlint-disable-next-line house/no-raw-git-command -- the kit's own Effect only, as `printed` says
  return Effect.map(Effect.orElseSucceed(printed('gh', ['api', `repos/${REPOSITORY}/pulls/${number}`, '--jq', '"base=" + .base.ref']), Function.constant('')), (text) => {
    return firstCapture(text, BASE_BRANCH);
  });
};

/**
 * A refused merge, with the one way on.
 */
const refusedMerge = (reason: string) => {
  return DecisionSchema.cases.Deny.make({
    fix: 'Ask the user to merge it: a merge into main is theirs.',
    reason,
  });
};

/**
 * Refuses the merge of a pull request into `main`, or of one GitHub does not say the target of.
 */
const targetDecision = Effect.fnUntraced(function* (number: string) {
  const base = yield* baseBranch(number);

  if (Option.isNone(base)) {
    return refusedMerge(`GitHub did not say which branch pull request #${number} merges into.`);
  }

  if (base.value !== 'main') {
    return ALLOW;
  }

  return refusedMerge(`Pull request #${number} merges into main.`);
});

/**
 * Refuses a merge into `main`, and a merge whose target it cannot read: one with no pull request number, with shell
 * syntax or another command around it, a flag beside how to merge, into another repository, or of a pull request
 * GitHub does not answer for. Any other Bash call passes, and so does the merge command's help, which merges nothing,
 * where it is the whole line. Out of its reach is a merge inside a script file, as it was out of the deny rules', one
 * whose words the line does not hold (a variable, an alias, another program), and one with an argument the search does
 * not read past: a line break in quotes in front of `merge`, the endpoint or the method, or, between two words of `gh`,
 * a `;`, `&` or `|` or more than twenty words.
 */
export const mergeTargetDecision = Effect.fnUntraced(function* (input: HookInput) {
  const merge = Option.filter(commandLine(input), Function.flow(withoutQuoting, mergesPullRequest));

  if (Option.isNone(merge) || MERGE_HELP.test(merge.value)) {
    return ALLOW;
  }

  const number = mergedPullRequest(merge.value);

  if (Option.isNone(number)) {
    return refusedMerge(`A merge is allowed only as one plain \`gh pr merge <number>\` or \`gh api -X PUT repos/${REPOSITORY}/pulls/<number>/merge\`, with no flag but how to merge, so its target can be checked.`);
  }

  return yield* targetDecision(number.value);
});
