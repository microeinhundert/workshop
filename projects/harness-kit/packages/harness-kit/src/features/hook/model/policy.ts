import { Array, type Context, type Duration, Effect, Option, Predicate, Schema } from 'effect';

import { type HookEvent, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { namesTool } from '#src/shared/model/tool-matcher.ts';

/**
 * The name of a Policy, unique in a configuration, such as `work-saved`; messages and logs name the Policy by it.
 */
export const PolicyIdSchema = Schema.NonEmptyString.annotate({
  description: "The Policy's name, unique in the configuration; messages and logs name the Policy by it.",
  examples: ['work-saved'],
}).pipe(Schema.brand('PolicyId'));

/**
 * The name of a Policy.
 */
export type PolicyId = typeof PolicyIdSchema.Type;

/**
 * What a Policy's hook call answers when the Policy fails, dies or runs out of time: `open` lets the call through,
 * `closed` refuses it.
 */
export const FailModeSchema = Schema.Literals(['closed', 'open']).annotate({
  description: "What the Policy's hook call answers when the Policy fails, dies or runs out of time: `open` lets the call through, `closed` refuses it.",
});

/**
 * A Policy's fail mode.
 */
export type FailMode = typeof FailModeSchema.Type;

/**
 * How a person loosens one Policy on purpose, outside the repository the agent works in:
 *
 * - `env`: an environment variable that, set to anything but nothing or `0` in the environment the session started
 *   with, lets through what the Policy refuses. A `NAME=value` prefix in a screened command is never read.
 * - `allowFile`: a file of the user's (`~/` names the home folder, `$CLAUDE_CONFIG_DIR/` the Claude Code configuration
 *   folder, `~/.claude` without the variable) that lets through what the Policy refuses while one of its lines is the
 *   Policy's id; `#` starts a comment, and a line naming no Policy changes nothing. A file inside the project is never
 *   read, since the agent could write it.
 */
export const PolicyOverrideSchema = Schema.Struct({
  allowFile: Schema.NonEmptyString.annotate({
    description:
      "A file of the user's (`~/` names the home folder, `$CLAUDE_CONFIG_DIR/` the Claude Code configuration folder, `~/.claude` without the variable) that lets through what the Policy refuses while one of its lines is the Policy's id; `#` starts a comment. A file inside the project is never read.",
    examples: ['~/.config/harness-kit/allow', '$CLAUDE_CONFIG_DIR/harness-kit/allow'],
  }).pipe(Schema.optionalKey),
  env: Schema.NonEmptyString.annotate({
    description: 'An environment variable that, set to anything but nothing or `0` in the environment the session started with, lets through what the Policy refuses. A `NAME=value` prefix in a screened command is never read.',
    examples: ['ALLOW_PUSH_TARGET'],
  }).pipe(Schema.optionalKey),
});

/**
 * A Policy's override.
 */
export type PolicyOverride = typeof PolicyOverrideSchema.Type;

/**
 * The prefix of an allow file that names a file in the home folder.
 */
export const ALLOW_FILE_HOME_PREFIX = '~/';

/**
 * The prefix of an allow file that names a file in the Claude Code configuration folder.
 */
export const ALLOW_FILE_CONFIG_DIR_PREFIX = '$CLAUDE_CONFIG_DIR/';

/**
 * Whether the repository's project is of a kind a Policy runs for, and why.
 */
export interface ProjectKindCheck {
  readonly note: string;
  readonly runs: boolean;
}

/**
 * One guardrail: the hook calls it applies to, the effect that decides one, and what happens when that effect fails.
 *
 * Its requirements are the services the effect that decides a call needs, provided where the Policies are listed.
 */
export interface Policy<Requirements = never> {
  /**
   * What it does once every Policy of the call has decided, with their merged Verdict, such as keeping the machine
   * awake only for a turn that goes on; it cannot change what they decided. It runs under `timeout` too, and a failure,
   * a defect or a timeout of it is logged as `policy_after_verdict_failed`.
   */
  readonly afterVerdict?: (input: HookInput, verdict: Verdict) => Effect.Effect<void, Error, Requirements>;
  /**
   * The agent types it runs for (the payload's `agent_type`, which only subagents and `--agent` main threads have);
   * every agent and the main session when absent.
   */
  readonly agentTypes?: readonly string[];
  /**
   * The Claude Code events it runs for.
   */
  readonly events: readonly HookEvent[];
  /**
   * A failure, a defect or a run longer than `timeout` allows the call when `open` and denies it when `closed`.
   */
  readonly failMode: FailMode;
  readonly id: PolicyId;
  /**
   * Set on a Policy that runs at `harness-kit settings sync` rather than on a hook event (its `events` are none): the
   * sync runs it as at a session start in the project's root and prints the context it gives, and `settings check`
   * runs it as a dry run (`DryRun`), failing on what it reports out of date (`reportedDrift`) and printing any other
   * context it gives as a warning.
   */
  readonly onSettingsSync?: boolean;
  /**
   * How a person may loosen it (an environment variable, a user-level allow file); a refusal it lets through becomes a
   * note in the hook's output.
   */
  readonly override?: PolicyOverride;
  /**
   * Set on a Policy limited to projects of some kinds (`projectKind`); tells for a call whether the repository's
   * project is of one of them and why, which `explain` prints.
   */
  readonly projectKindCheck?: (input: HookInput) => Effect.Effect<ProjectKindCheck, Error>;
  /**
   * Decides one call; it may fail with any error (a `Schema.TaggedError`, say) or die, which `failMode` answers.
   */
  readonly run: (input: HookInput) => Effect.Effect<Decision, Error, Requirements>;
  /**
   * How long a run may take. At the timeout `run` is interrupted and its finalizers run before the call is answered,
   * so a process it starts carries `forceKillAfter`.
   */
  readonly timeout: Duration.Duration;
  /**
   * The tools it runs for on `PreToolUse` and `PostToolUse`, each an exact name (`Bash`) or a name with `*` for any run
   * of characters (`mcp__tracker__*`, `mcp__*__createIssue`); every tool when absent. Events without a tool ignore it.
   */
  readonly tools?: readonly string[];
}

/**
 * The parts of a Policy that say which hook calls it runs for.
 */
type PolicyMatchers = Pick<Policy, 'agentTypes' | 'events' | 'tools'>;

/**
 * The tool a hook call is about, when its event has one.
 */
const toolOf = (input: HookInput) => {
  return Option.map(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse', 'PreToolUse'])), (call) => {
    return call.toolName;
  });
};

/**
 * Whether a Policy runs for the event of the given call.
 */
const runsForEvent = (input: HookInput) => {
  return (policy: PolicyMatchers) => {
    return Array.contains(policy.events, input._tag);
  };
};

/**
 * Whether a Policy runs for the tool of the given call; a call without a tool, or a Policy without tools, always runs.
 */
const runsForTool = (input: HookInput) => {
  return (policy: PolicyMatchers) => {
    const tool = toolOf(input);

    if (Option.isNone(tool) || Predicate.isUndefined(policy.tools)) {
      return true;
    }

    return Array.some(policy.tools, namesTool(tool.value));
  };
};

/**
 * Whether a Policy runs for the agent type of the given call; a Policy without agent types always runs.
 */
const runsForAgent = (input: HookInput) => {
  return (policy: PolicyMatchers) => {
    const agentTypes = policy.agentTypes;

    if (Predicate.isUndefined(agentTypes)) {
      return true;
    }

    return Option.exists(input.agentType, (agentType) => {
      return Array.contains(agentTypes, agentType);
    });
  };
};

/**
 * Whether a Policy runs for the given hook call: it names the call's event, and its tools and agent types, where it
 * has them, name the call's.
 */
export const appliesTo = <Requirements>(policy: Policy<Requirements>, input: HookInput) => {
  return Predicate.and(runsForEvent(input), Predicate.and(runsForTool(input), runsForAgent(input)))(policy);
};

/**
 * The Policy with the given services provided to its `run` and its `afterVerdict`, as the list of Policies a hook runs
 * holds it: where the Policies are listed, each gets the services it needs.
 */
export const providePolicy = <Requirements>(policy: Policy<Requirements>, services: Context.Context<Requirements>): Policy => {
  const { afterVerdict, run, ...rest } = policy;

  const provided: Policy = {
    ...rest,
    run: (input) => {
      return Effect.provideContext(run(input), services);
    },
  };

  if (Predicate.isUndefined(afterVerdict)) {
    return provided;
  }

  return {
    ...provided,
    afterVerdict: (input, verdict) => {
      return Effect.provideContext(afterVerdict(input, verdict), services);
    },
  };
};
