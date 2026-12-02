import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, outcomes, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('self-protection over arithmetic', (it) => {
  it.effect('refuses a substitution hidden in a value bash evaluates as arithmetic, which no parser expands', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = ["let 'a[$(id)]'", "x='a[$(id)]'; (( x ))", "declare -i n='a[$(id)]'", "typeset -i n='a[$(id)]'", "x='a[$(id)]'; [[ $x -eq 1 ]]", "printf -v 'a[$(id)]' %s 1", "unset 'a[$(id)]'", "read 'a[$(id)]' < /dev/null", "let 'a[`id`]'"];

      const refused = yield* refusals(list, project.root, commands);
      const answer = yield* answerTo(list, bashIn(project.root, "unset 'a[$(id)]'"));

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
      assert.include(answer, 'The command makes bash evaluate');
    });
  });

  it.effect('lets arithmetic over plain values through, and asks about arithmetic over a value the line does not give', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['i=0; let i=i+1', 'x=1; (( x ))', 'unset a', 'declare -i n=2', 'echo "[$(date)]"', 'let i=i+1', 'REPLY=1; select d in a; do (( REPLY )); done'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, ['allow', 'allow', 'allow', 'allow', 'allow', 'ask', 'ask']);
    });
  });

  it.effect('refuses a command hidden in a value bash runs code from: a prompt expansion, a subscript, an offset, an indirection, a -v test, declare and local', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        `x='$(id)'; echo \${x@P}`,
        `x='a[$(id)]'; echo "\${arr[x]}"`,
        `y=v; x='a[$(id)]'; echo "\${y:x}"`,
        `a=1; x='a[$(id)]'; echo \${!x}`,
        "[[ -v 'a[$(id)]' ]]",
        "test -v 'a[$(id)]'",
        "[ -v 'a[$(id)]' ]",
        "declare 'a[$(id)]=1'",
        "declare -n r='a[$(id)]'; echo $r",
        "f(){ local 'a[$(id)]=1'; }; f",
        "let 'a[b[0]+$(id)]'",
        "y='a[$(id)]'; x=y; (( x ))",
      ];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('lets a value through that no construct of the line runs code from', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = ['echo "[$(date)]"; i=0; (( i++ ))', `x='a[$(id)]'; echo "\${x}"; i=0; (( i++ ))`, `x='a[$(id)]'; echo \${x:-z}`, 'declare x=$(pwd)', "printf '%s' 'a[$(id)]'", "export 'a[$(id)]=1'"];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('refuses a command hidden in the words of a for … in list, a case subject or a case pattern, as in a simple command', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        `x='a[$(id)]'; for i in "\${arr[x]}"; do echo "$i"; done`,
        `x='$(id)'; for i in \${x@P}; do :; done`,
        `x='a[$(id)]'; case "\${arr[x]}" in *) ;; esac`,
        `x='$(id)'; case \${x@P} in *) ;; esac`,
        `x='a[$(id)]'; case y in "\${arr[x]}") ;; esac`,
      ];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
    });
  });

  it.effect('refuses a command hidden in a redirection target, of a simple command, a compound command or a heredoc opener, as in a word', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const write = 'a[$(touch .claude/settings.json)]';
      const example = `x='${write}'; echo hi > "\${arr[x]}"`;

      const commands = [
        example,
        `x='${write}'; echo hi 2>> \${arr[x]}`,
        `x='${write}'; { echo hi; } > "\${arr[x]}"`,
        `x='${write}'; while false; do :; done > "\${arr[x]}"`,
        `x='${write}'; cat <<EOF > "\${arr[x]}"\nhi\nEOF`,
        `x='${write}'; cat <<< "\${arr[x]}"`,
        `x='$(touch .claude/settings.json)'; echo hi > \${x@P}`,
      ];

      const refused = yield* refusals(list, project.root, commands);
      const answer = yield* answerTo(list, bashIn(project.root, example));

      assert.deepStrictEqual(refused, Array.replicate(true, commands.length));
      assert.include(answer, 'The command makes bash evaluate');
    });
  });

  it.effect('lets a redirection to a plain target through, and asks about one a subscript or a value that is a pattern builds', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['echo hi > out.txt', 'cat <<EOF > out.txt\nhi\nEOF', `x='a[$(id)]'; echo hi > "\${x}"`, `i=0; echo hi > "\${arr[i]}"`];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, ['allow', 'allow', 'ask', 'ask']);
    });
  });

  it.effect('lets a for … in list or a case over plain values through', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);
      const list = yield* projectPolicies(project);
      const commands = ['for f in *.ts "$HOME"; do echo "$f"; done', `x='a[$(id)]'; for i in "\${x}"; do :; done`, 'case "$1" in a|b) echo "$1" ;; esac', `x='a[$(id)]'; case \${x:-z} in *) ;; esac`];

      const refused = yield* refusals(list, project.root, commands);

      assert.deepStrictEqual(refused, Array.replicate(false, commands.length));
    });
  });
});
