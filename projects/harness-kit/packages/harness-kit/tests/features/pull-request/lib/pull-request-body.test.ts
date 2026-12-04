import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Function, Option, Ref, type Schema } from 'effect';

import { ForgeTarget } from '#src/features/forge/model/forge-target.ts';
import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';
import { recordingTracker } from '#tests/helpers/fake-tracker.ts';
import { bashAfter, handOffRule, mcpCall, pullRequestForge, pullRequestOf } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * Only the PR-body section of the pull request checks.
 */
const BODY: Schema.Json = {
  currency: false,
  exists: false,
};

/**
 * What `gh pr create` prints: the new pull request's URL.
 */
const CREATED: Schema.Json = {
  stdout: 'https://github.com/team/app/pull/7\n',
};

/**
 * What `gh pr create --repo other/repo` prints: the URL of a pull request of another repository.
 */
const OTHER_REPOSITORY_CREATED: Schema.Json = {
  stdout: 'https://github.com/other/repo/pull/7\n',
};

/**
 * What a check of the body may change: the title of the pull request, and a wrapper of the forge it reads from.
 */
interface BodyAnswerOptions {
  readonly observing?: (forge: ForgePort) => ForgePort;
  readonly title?: string;
}

/**
 * The forge, recording the repository each `pr_get` is asked to read from.
 */
const observingTargets = (targets: Ref.Ref<readonly Option.Option<string>[]>) => {
  return (forge: ForgePort): ForgePort => {
    return {
      ...forge,
      prGet: (input) => {
        return Effect.flatMap(Effect.service(ForgeTarget), (target) => {
          return Effect.andThen(Ref.update(targets, Array.append(target.repository)), forge.prGet(input));
        });
      },
    };
  };
};

/**
 * The check's answer to a Bash call that ran the command, with the pull request #7 holding the body and title.
 */
const bodyAnswer = Effect.fnUntraced(function* (call: (cwd: string) => HookInput, body: string, options: BodyAnswerOptions = {}) {
  const { observing = Function.identity, title = 'HAP-12 Fix the login' } = options;

  const cwd = yield* temporaryDirectory();
  const rule = yield* handOffRule('pull-request', BODY);

  const { asked, forge } = yield* pullRequestForge({
    'feature/hap-12-login': pullRequestOf('feature/hap-12-login', {
      body,
      title,
    }),
  });

  const { tracker } = yield* recordingTracker({
    capabilities: Function.constant(
      Effect.succeed({
        cliWritePatterns: [],
        createPatterns: [],
        issueUrlTemplate: 'https://tracker.example/browse/{key}',
        keyPattern: RegExpTextSchema.make('[A-Z][A-Z0-9]*-[0-9]+'),
        mcpWriteTools: [],
        operations: [],
      }),
    ),
  });

  const decision = yield* rule.run(call(cwd)).pipe(placedAt(cwd), Effect.provideService(Forge, observing(forge)), Effect.provideService(Tracker, tracker));

  return {
    asked: yield* asked,
    decision,
  };
});

/**
 * A Bash call that ran the command and printed the given answer.
 */
const ran = (command: string, response: Schema.Json = CREATED) => {
  return (cwd: string) => {
    return bashAfter(command, cwd, response);
  };
};

/**
 * The refusal's text, empty for any other Decision.
 */
const refusal = (decision: Decision) => {
  if (!DecisionSchema.guards.Deny(decision)) {
    return '';
  }

  return `${decision.reason}\n${decision.fix}`;
};

/**
 * The tag of the answer to a create whose pull request holds the body.
 */
const createdWith = (body: string) => {
  return Effect.map(bodyAnswer(ran('gh pr create --draft --fill'), body), (answer) => {
    return answer.decision._tag;
  });
};

layer(SESSION_STATE_LAYER)('pull request body', (it) => {
  it.effect('reads the pull request back from the repository the create command printed', () => {
    return Effect.gen(function* () {
      const targets = yield* Ref.make<readonly Option.Option<string>[]>([]);
      const create = ran('gh pr create --repo other/repo --fill', OTHER_REPOSITORY_CREATED);

      yield* bodyAnswer(create, 'https://tracker.example/browse/HAP-12', {
        observing: observingTargets(targets),
      });

      const asked = yield* Ref.get(targets);

      assert.deepStrictEqual(asked, [Option.some('other/repo')]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a bare link on the first line passes', () => {
    return Effect.gen(function* () {
      const answer = yield* createdWith('https://tracker.example/browse/HAP-12\n\nFixes the login.');

      assert.strictEqual(answer, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('blocks a Markdown-wrapped link, prose around the link, the link on a later line and an empty body', () => {
    return Effect.gen(function* () {
      const bodies = ['[HAP-12](https://tracker.example/browse/HAP-12)', 'See https://tracker.example/browse/HAP-12 for why.', 'Fixes the login.\nhttps://tracker.example/browse/HAP-12', ''];

      const answers = yield* Effect.forEach(bodies, createdWith, {
        concurrency: 1,
      });

      assert.deepStrictEqual(answers, ['Deny', 'Deny', 'Deny', 'Deny']);
    }).pipe(withEnvironment({}));
  });

  it.effect('leading blank lines are fine, and so are carriage returns either way', () => {
    return Effect.gen(function* () {
      const answers = yield* Effect.forEach(['\n\n  \nhttps://tracker.example/browse/HAP-12\nMore', 'https://tracker.example/browse/HAP-12\r\n\r\nMore', '\r\nhttps://tracker.example/browse/HAP-12\r'], createdWith, {
        concurrency: 1,
      });

      assert.deepStrictEqual(answers, ['Allow', 'Allow', 'Allow']);
    }).pipe(withEnvironment({}));
  });

  it.effect('the refusal names the key guessed from the title, or says it could not guess one', () => {
    return Effect.gen(function* () {
      const guessed = yield* bodyAnswer(ran('gh pr create --fill'), 'Fixes the login.');

      const unguessed = yield* bodyAnswer(ran('gh pr create --fill'), 'Fixes the login.', {
        title: 'Fix the login',
      });

      assert.include(refusal(guessed.decision), 'put https://tracker.example/browse/HAP-12 alone on its first line');
      assert.include(refusal(guessed.decision), 'gh pr edit 7 --body-file pr-7-body.md');
      assert.include(refusal(unguessed.decision), 'the title names no key to guess it from');
    }).pipe(withEnvironment({}));
  });

  it.effect('an edit without --body still re-checks; an env-prefixed create and a zsh -ic wrapper are matched', () => {
    return Effect.gen(function* () {
      const commands = ['gh pr edit 7 --title "HAP-12 Fix"', 'CI=1 sudo gh pr create --fill', "zsh -ic 'gh pr create --fill'"];

      const answers = yield* Effect.forEach(
        commands,
        (command) => {
          return Effect.map(bodyAnswer(ran(command), 'Fixes the login.'), (answer) => {
            return answer.decision._tag;
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, ['Deny', 'Deny', 'Deny']);
    }).pipe(withEnvironment({}));
  });

  it.effect('a read (gh pr view) is never blocked, and prose about the commands is inert: a commit message, an echo, a grep, a heredoc commit', () => {
    return Effect.gen(function* () {
      const heredoc = unindent`
        git commit -F - <<'EOF'
        Run gh pr create --fill next.
        EOF
      `;

      const commands = ['gh pr view 7', 'git commit -m "then gh pr create"', 'echo gh pr create', 'grep -r "gh pr edit" docs', heredoc];

      const answers = yield* Effect.forEach(
        commands,
        (command) => {
          return bodyAnswer(ran(command), 'Fixes the login.');
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(answers, (answer) => {
          return [answer.decision._tag, answer.asked.length];
        }),
        Array.map(commands, Function.constant(['Allow', 0])),
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('a backticked create in prose is inert, but a write after that documentation is still checked', () => {
    return Effect.gen(function* () {
      const inert = yield* bodyAnswer(ran('echo "`gh pr create`"'), 'Fixes the login.');
      const checked = yield* bodyAnswer(ran('echo "`gh pr create`" && gh pr create --fill'), 'Fixes the login.');

      assert.deepStrictEqual([inert.decision._tag, checked.decision._tag], ['Allow', 'Deny']);
    }).pipe(withEnvironment({}));
  });

  it.effect('fails open: an answer without a pull request URL and another tool are allowed', () => {
    return Effect.gen(function* () {
      const noUrl = yield* bodyAnswer(
        ran('gh pr create --fill', {
          stdout: 'error: no commits',
        }),
        'Fixes the login.',
      );

      const other = yield* bodyAnswer((cwd) => {
        return mcpCall(
          {
            input: {},
            response: CREATED,
            tool: 'mcp__forge__create',
          },
          cwd,
        );
      }, 'Fixes the login.');

      assert.deepStrictEqual([noUrl.decision._tag, noUrl.asked, other.decision._tag], ['Allow', [], 'Allow']);
    }).pipe(withEnvironment({}));
  });
});
