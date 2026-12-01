import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { bashIn, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration with the Policies that read the writes of a Bash command line besides the default ones: a
 * `protected-paths` entry over `secrets/`.
 */
const WRITE_GUARDS_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/**'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * How the Policies answer a Bash command at the project's root: `refuse` for a denial, `ask` for a question, `allow`
 * otherwise.
 */
const outcomeOf = Effect.fnUntraced(function* (command: string) {
  const project = yield* protectedProject(WRITE_GUARDS_CONFIG);
  const list = yield* projectPolicies(project);
  const verdict = yield* dispatchHook(list.policies, bashIn(project.root, command));

  if (Option.isSome(verdict.denial)) {
    return 'refuse';
  }

  if (Option.isSome(verdict.question)) {
    return 'ask';
  }

  return 'allow';
});

layer(SESSION_STATE_LAYER)('A command line the parser reads only in part', (it) => {
  it.effect.each([
    {
      command: 'echo "{} > .claude/settings.json',
      outcome: 'refuse',
      rule: 'self-protection, on raw text naming a guarded area next to a write',
    },
    {
      command: 'chmod 000 .claude/settings.json "',
      outcome: 'refuse',
      rule: 'self-protection, on raw text naming a guarded area next to chmod',
    },
    {
      command: "find . -fprint secrets/token '",
      outcome: 'refuse',
      rule: 'protected-paths, on raw text naming a protected path next to a find action that writes',
    },
    {
      command: 'echo "k > secrets/token',
      outcome: 'refuse',
      rule: 'protected-paths, on raw text naming a protected path next to a write',
    },
    {
      command: 'git commit -m "wip --no-verify',
      outcome: 'refuse',
      rule: 'hook-bypass, on raw text holding a bypass flag',
    },
    {
      command: 'cat <<EOF > /tmp/out.txt\nnote $(echo {} > .claude/settings.json "\nEOF',
      outcome: 'refuse',
      rule: 'self-protection, on raw text that keeps a write substituted in an unquoted heredoc body',
    },
    {
      command: "cat <<'EOF' > /tmp/out.txt\necho {} > .claude/settings.json and k > secrets/token\nEOF\necho \"unterminated",
      outcome: 'ask',
      rule: 'self-protection and protected-paths ask, on raw text without a quoted heredoc body, which runs nothing',
    },
    {
      command: "git commit -F - <<'EOF'\nwip --no-verify\nEOF\necho \"unterminated",
      outcome: 'ask',
      rule: 'hook-bypass passes, on raw text without a quoted heredoc body, which runs nothing',
    },
    {
      command: 'cat .claude/settings.json secrets/token "',
      outcome: 'ask',
      rule: 'self-protection and protected-paths ask, on raw text that only reads, since they cannot tell what an unparsed command writes',
    },
  ])('is decided by each rule on its own: $rule', ({ command, outcome }) => {
    return Effect.gen(function* () {
      const actual = yield* outcomeOf(command);

      assert.strictEqual(actual, outcome);
    });
  });
});
