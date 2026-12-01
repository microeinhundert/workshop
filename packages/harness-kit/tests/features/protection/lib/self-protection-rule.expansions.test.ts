import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection over parameter expansions', (it) => {
  it.effect(`refuses a redirect whose target a \${…} operator builds from text naming a guarded area`, () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = [`X=a; echo {} > "\${X/a/.claude}/settings.json"`, `X=a; echo {} > "\${X:+.claude}/settings.json"`, `echo {} > \${X:-.claude}/settings.json`];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a write whose target expands a variable the line assigned a command substitution, as a scalar or as an array', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = [`d=$(echo .cla); echo x > "\${d}ude/settings.json"`, `d=($(echo .cla)); echo x > "\${d}ude/settings.json"`];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, [true, true]);
    });
  });

  it.effect(`refuses a write bash 5.3's \${ …; } and \${| …; } run`, () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = [`echo \${ echo {} > .claude/settings.json; }`, `echo "\${| rm -rf .claude; }"`];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a write a command substitution runs in an unquoted heredoc body, and lets the same body under a quoted opener through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const body = '\nnote $(echo {} > .claude/settings.json)\nEOF';
      const commands = [`cat <<EOF${body}`, `cat <<-EOF > notes.txt${body}`, `cat <<'EOF'${body}`, `cat <<"EOF" > notes.txt${body}`];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, [true, true, false, false]);
    });
  });

  it.effect(`refuses a write whose target a \${…} builds from a variable holding a guarded path, whatever follows its name`, () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const operators = [':0', '[0]', '-', ':-y', '%zz', '#', '@P', '^^', ',,'];

      const commands = [
        ...Array.map(operators, (operator) => {
          return Array.join(['x=.claude/settings.json; echo {} > $', '{x', operator, '}'], '');
        }),
        `x=.claude/settings.json; echo {} | tee \${x:0}`,
        `p=.claude; x=p; echo {} > "\${!x}/settings.json"`,
      ];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });
});
