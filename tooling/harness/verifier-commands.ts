// oxlint-disable eslint/no-restricted-imports -- by path, as harness.config.ts says

import { DecisionSchema, type HookInput } from '@microeinhundert/harness-kit';
import { Effect, Option } from '@microeinhundert/harness-kit/effect';

import { ALLOW, commandLine, matchesAny, SHELL_SYNTAX } from './bash-calls.ts';

/**
 * A folder or file the verifier may name, as a pattern's source: an absolute path with no `..` in it, so the checkout
 * or worktree a check runs in is the one the command names.
 */
const ABSOLUTE_PATH = '/(?!\\S*\\.\\.)\\S*';

/**
 * The checks the verifier may run, as a pattern's source and as the refusal lists them: `npm` scripts with no option
 * that writes, among them the root check's background form (`check:agent`, then `check:agent -- wait`).
 */
const SCRIPTS = 'check|check:agent|workspace:check|test:coverage|lint|typecheck|test|fmt:check|boundaries';

/**
 * What names the folder a check runs in, as a pattern's source.
 */
const PREFIX = `--prefix ${ABSOLUTE_PATH}`;

/**
 * What a check may be given behind `--`, as a pattern's source: words, and the `--filter` of turbo, so none of the
 * options that write (`--fix`, `-u`, `--write`).
 */
const SCRIPT_ARGUMENTS = '(?: --(?: --filter(?:=\\S+)?| [^\\s-]\\S*)*)?';

/**
 * A check, in the folder it runs from or the one `--prefix` names, given once in front of the script or behind it.
 */
const CHECK = new RegExp(`^npm run (?:-s )?(?!--prefix .* --prefix )(?:${PREFIX} )?(?:${SCRIPTS})(?: ${PREFIX})?${SCRIPT_ARGUMENTS}$`, 'u');

/**
 * Read-only git without `--output`, in the folder it runs from or the one `-C` names; of `rev-parse` and `branch` only
 * the forms that print the tip's commit and branch.
 */
const READ_ONLY_GIT = new RegExp(`^git (?:-C ${ABSOLUTE_PATH} )?(?:(?:status|diff|log|show)(?: (?!--output)\\S+)*|rev-parse (?:--short )?HEAD|branch --show-current)$`, 'u');

/**
 * The version of node, and the last lines of a file, for the verdict of an output longer than the Read tool takes.
 */
const READING = new RegExp(`^(?:node (?:-v|--version)|tail -n \\d+ ${ABSOLUTE_PATH})$`, 'u');

/**
 * Whether a command line is one the verifier may run, matched whole.
 */
const isListedVerifierCommand = matchesAny([CHECK, READ_ONLY_GIT, READING]);

/**
 * Whether the verifier may run a command line: one listed command, with no shell syntax around it.
 */
const isVerifierCommand = (line: string) => {
  return !SHELL_SYNTAX.test(line) && isListedVerifierCommand(line);
};

/**
 * The verifier's refusal, whose reason lists the commands it may run.
 */
const VERIFIER_REFUSAL = DecisionSchema.cases.Deny.make({
  fix: 'Report the check to the orchestrator instead of running it.',
  reason: `The verifier runs only, each alone: npm run [-s] ${SCRIPTS} [-- <words>|--filter], --prefix /<folder> before or after the script; git [-C /<folder>] status|diff|log|show (no --output)|rev-parse [--short] HEAD|branch --show-current; tail -n <count> /<file>; node -v.`,
});

/**
 * The verifier's Bash calls: a listed command passes, any other is refused, so the agent stays read-only whatever its
 * prompt says. Claude Code's own rules cannot tell one agent from another; the hook input's `agent_type` can.
 */
export const verifierDecision = (input: HookInput) => {
  return Effect.succeed(Option.exists(commandLine(input), isVerifierCommand) ? ALLOW : VERIFIER_REFUSAL);
};
