import { Array, Effect, Function, Option, Schema, String, Struct } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import type { BashRule } from '#src/features/git/lib/bash-guard.ts';
import { AgentIdSchema, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import type { ProjectSettings } from '#src/features/project/model/project-settings.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { recordingGit, scriptedGit, type ScriptedRepositories, silentGit } from '#tests/helpers/scripted-git.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The folder stand-in calls start in, and the home folder of the hook.
 */
export const WORK = {
  home: '/home/agent',
  repository: '/work/repository',
};

/**
 * A command guard's rule, as the tests run it: on git reads and the kit's services, with an optional `Forge`.
 */
export type GuardRule = BashRule<GitReads | PolicyServices>;

/**
 * A command guard's rule still to be built from its options, as the tests name it at module scope.
 */
export type GuardRuleOf = Effect.Effect<GuardRule, Schema.SchemaError>;

/**
 * The rule a guard builds from options as a configuration writes them, decoded by its options' Schema.
 */
export const guardRule = <Options, Encoded>(schema: Schema.Codec<Options, Encoded>, make: (options: Options) => GuardRule, options: Encoded): GuardRuleOf => {
  return Effect.map(Schema.decodeEffect(schema)(options), make);
};

/**
 * A `PreToolUse` call of Bash with the given command, starting in the given folder (the stand-in repository unless
 * named).
 */
export const bashIn = (command: string, cwd = WORK.repository): HookInput => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    cwd,
  });
};

/**
 * A `PreToolUse` call of Bash from a subagent of the given type (it carries `agent_id`), from the given folder.
 */
export const bashFromSubagent = (command: string, agentType: string, cwd = WORK.repository): HookInput => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    agentId: Option.some(AgentIdSchema.make('agent-1')),
    agentType: Option.some(agentType),
    cwd,
  });
};

/**
 * A `PreToolUse` call of Bash from a main thread started with `--agent` of the given type (it carries `agent_type`
 * only).
 */
export const bashFromAgentSession = (command: string, agentType: string): HookInput => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    agentType: Option.some(agentType),
    cwd: WORK.repository,
  });
};

/**
 * A `PostToolUse` call of Bash with the given command, which ran in the given folder (the stand-in repository unless
 * named).
 */
export const bashRan = (command: string, cwd = WORK.repository): HookInput => {
  return HookInputSchema.cases.PostToolUse.make({
    ...Struct.omit(preToolUse(command), ['_tag']),
    cwd,
  });
};

/**
 * What a guard answered, short: `allow`, or the refusal's reason and fix on two lines.
 */
export const answerText = (decision: Decision) => {
  return DecisionSchema.match(decision, {
    Allow: Function.constant('allow'),
    Ask: Function.constant('allow'),
    BlockStop: ({ fix, reason }) => {
      return `${reason}\n${fix}`;
    },
    Context: Function.constant('allow'),
    Deny: ({ fix, reason }) => {
      return `${reason}\n${fix}`;
    },
  });
};

/**
 * Runs a guard's rule for a call on the given git reads, with `$HOME` set; gives its answer as {@link answerText}.
 */
const answerOn = Effect.fnUntraced(function* (rule: GuardRuleOf, repositories: ScriptedRepositories, input: HookInput) {
  const built = yield* rule;

  const decision = yield* built.run(input).pipe(
    Effect.provideService(GitReads, scriptedGit(repositories)),
    withEnvironment({
      HOME: WORK.home,
    }),
  );

  return answerText(decision);
});

/**
 * Runs a command guard's rule for a call, on stand-in repositories, in the stand-in repository's root, with no project
 * listed.
 */
export const judge = (rule: GuardRuleOf, repositories: ScriptedRepositories, input: HookInput) => {
  return answerOn(rule, repositories, input).pipe(placedAt(WORK.repository));
};

/**
 * The git reads a guard's rule makes for a call on stand-in repositories, in the stand-in repository's root, each its
 * arguments joined with spaces, in order.
 */
export const readsOf = Effect.fnUntraced(function* (rule: GuardRuleOf, repositories: ScriptedRepositories, input: HookInput) {
  const built = yield* rule;
  const { gitReads, reads } = yield* recordingGit(repositories);

  yield* built.run(input).pipe(
    Effect.provideService(GitReads, gitReads),
    withEnvironment({
      HOME: WORK.home,
    }),
    placedAt(WORK.repository),
  );

  return yield* reads;
});

/**
 * {@link judge} with the repository's project resolved by the given settings.
 */
export const judgeInProject = (settings: ProjectSettings) => {
  return Effect.fnUntraced(function* (rule: GuardRuleOf, repositories: ScriptedRepositories, input: HookInput) {
    const resolver = yield* makeProjectResolver(settings);

    return yield* answerOn(rule, repositories, input).pipe(
      Effect.provideService(
        PolicyRoot,
        PolicyRoot.of({
          root: WORK.repository,
        }),
      ),
      Effect.provideService(ProjectResolver, resolver),
    );
  });
};

/**
 * Runs an effect for each item in order, one after another.
 */
export const inOrder = <Item, Success, Failure, Requirements>(items: readonly Item[], run: (item: Item) => Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.forEach(items, run, {
    concurrency: 1,
  });
};

/**
 * The answers of a guard for several commands from the stand-in repository, in order.
 */
export const judgeAll = (rule: GuardRuleOf, repositories: ScriptedRepositories, commands: readonly string[]) => {
  return inOrder(commands, (command) => {
    return judge(rule, repositories, bashIn(command));
  });
};

/**
 * Whether every answer refuses.
 */
export const allRefused = (answers: readonly string[]) => {
  return Array.every(answers, (answer) => {
    return answer !== 'allow';
  });
};

/**
 * Whether no answer refuses.
 */
export const noneRefused = (answers: readonly string[]) => {
  return Array.every(answers, (answer) => {
    return answer === 'allow';
  });
};

/**
 * The first line of a refusal (its reason), or `allow`.
 */
export const reasonOf = (answer: string) => {
  return Array.headNonEmpty(String.split(answer, '\n'));
};

/**
 * The reasons of several answers.
 */
export const reasonsOf = (answers: readonly string[]) => {
  return Array.map(answers, reasonOf);
};

/**
 * The failure a command guard's rule fails with for a call when git gives no answer, which its fail mode then decides.
 */
export const failureWithoutGit = Effect.fnUntraced(function* (rule: GuardRuleOf, input: HookInput) {
  const built = yield* rule;

  return yield* built.run(input).pipe(
    Effect.provideService(GitReads, silentGit),
    withEnvironment({
      HOME: WORK.home,
    }),
    placedAt(WORK.repository),
    Effect.flip,
  );
});
