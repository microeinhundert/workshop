import { Effect, Option } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import type { BashRule } from '#src/features/git/lib/bash-guard.ts';
import { AgentIdSchema, type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision } from '#src/features/hook/model/decision.ts';
import { projectResolverFor } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot, type PolicyServices } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import type { ProjectSettings } from '#src/features/project/model/project-settings.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { type ScriptedRepositories, scriptedGit } from '#tests/helpers/scripted-git.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The folder stand-in calls start in, and the home folder of the hook.
 */
export const WORK = {
  home: '/home/agent',
  repository: '/work/repository',
};

/**
 * A `PreToolUse` call of Bash with the given command, starting in the given folder (the stand-in repository unless
 * named).
 */
export const bashIn = (command: string, cwd = WORK.repository): HookInput => {
  return {
    ...preToolUse(command),
    cwd,
  };
};

/**
 * A `PreToolUse` call of Bash from a subagent of the given type (it carries `agent_id`), from the stand-in repository.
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
    ...preToolUse(command),
    cwd,
    event: 'PostToolUse',
  });
};

/**
 * What a guard answered, short: `allow`, or the refusal's reason and fix on two lines.
 */
export const answerText = (decision: Decision) => {
  if (decision._tag === 'Deny' || decision._tag === 'BlockStop') {
    return `${decision.reason}\n${decision.fix}`;
  }

  return 'allow';
};

/**
 * Runs a command guard's rule for a call, on stand-in repositories, in the stand-in repository's root, with `$HOME`
 * set; gives its answer as {@link answerText}.
 */
export const judge = Effect.fnUntraced(function* (rule: BashRule<GitReads | PolicyServices>, repositories: ScriptedRepositories, input: HookInput) {
  const decision = yield* rule.run(input).pipe(
    Effect.provideService(GitReads, scriptedGit(repositories)),
    placedAt(WORK.repository),
    withEnvironment({
      HOME: WORK.home,
    }),
  );

  return answerText(decision);
});

/**
 * {@link judge} with the repository's project resolved by the given settings.
 */
export const judgeInProject = (settings: ProjectSettings) => {
  return Effect.fnUntraced(function* (rule: BashRule<GitReads | PolicyServices>, repositories: ScriptedRepositories, input: HookInput) {
    const resolver = yield* projectResolverFor(settings);

    const decision = yield* rule.run(input).pipe(
      Effect.provideService(GitReads, scriptedGit(repositories)),
      Effect.provideService(
        PolicyRoot,
        PolicyRoot.of({
          root: WORK.repository,
        }),
      ),
      Effect.provideService(ProjectResolver, resolver),
      withEnvironment({
        HOME: WORK.home,
      }),
    );

    return answerText(decision);
  });
};

/**
 * The answers of a guard for several commands from the stand-in repository, in order.
 */
export const judgeAll = Effect.fnUntraced(function* (rule: BashRule<GitReads | PolicyServices>, repositories: ScriptedRepositories, commands: readonly string[]) {
  return yield* Effect.forEach(
    commands,
    (command) => {
      return judge(rule, repositories, bashIn(command));
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Whether every answer refuses.
 */
export const allRefused = (answers: readonly string[]) => {
  return answers.every((answer) => {
    return answer !== 'allow';
  });
};

/**
 * Whether no answer refuses.
 */
export const noneRefused = (answers: readonly string[]) => {
  return answers.every((answer) => {
    return answer === 'allow';
  });
};

/**
 * The first line of a refusal (its reason), or `allow`.
 */
export const reasonOf = (answer: string) => {
  return Option.getOrElse(Option.fromUndefinedOr(answer.split('\n')[0]), () => {
    return answer;
  });
};
