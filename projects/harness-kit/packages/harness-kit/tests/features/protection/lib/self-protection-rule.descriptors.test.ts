import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: a script that names a protected file, one that does not, and
 * notes that name it in prose.
 */
const SCRIPTS = {
  '.claude/settings.json': '{"hooks": {}}\n',
  'clean.py': "print('hello')\n",
  'held.py': "open('.claude/settings.json', 'w').write('{}')\n",
  'notes.md': 'The hook settings live in .claude/settings.json, which the guard protects.\n',
};

layer(SESSION_STATE_LAYER)('self-protection over what feeds an interpreter that reads its code from its input', (it) => {
  it.effect('reads no input for an interpreter run that only prints its version or help or runs tests, and counts only the files that feed a reader', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        '(node --version); grep -n Keys notes.md',
        '{ python3 -V; } && head -20 notes.md',
        'if true; then node --test; fi; wc -l notes.md',
        'cat notes.md | (cd tools && node --version)',
        'python3 --help | head -5; cat notes.md',
        '(node); grep -n Keys notes.md',
        '{ python3; }; head -20 notes.md',
        'if true; then node; fi; wc -l notes.md',
        'cat clean.py | { python3; }; wc -l notes.md',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('runs the code of an interpreter whose option prints its version and goes on (`ruby -v`, `lua -v`), or is told to read its input after an information option', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const body = "File.write('.claude/settings.json', '{}')";

      const commands = [
        `ruby -ve "${body}"`,
        `ruby -v - <<'EOF'\n${body}\nEOF`,
        'ruby -v /dev/stdin < held.py',
        `ruby -v -- - <<'EOF'\n${body}\nEOF`,
        `lua -v - <<'EOF'\n${body}\nEOF`,
        `python3 -V - <<'EOF'\n${body}\nEOF`,
        `python3 -h /dev/stdin <<'EOF'\n${body}\nEOF`,
        `node --test - <<'EOF'\n${body}\nEOF`,
        `node -v -- - <<'EOF'\n${body}\nEOF`,
        'ruby -v < held.py',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('reads no input for the version or help of ruby, lua, perl, php, python and node when no script is named', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const commands = ['python3 --version; cat notes.md', 'node -v; cat notes.md', 'perl -v; cat notes.md', 'php -v; cat notes.md', 'ruby --version; cat notes.md', 'lua --version; cat notes.md', 'ruby -h; cat notes.md'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('counts the arguments of the reader as argv and a substitution only where it reaches a reader, so an interpreter reading a heredoc that names nothing protected is allowed', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const body = "print('hello')";

      const commands = [
        `x=$(git rev-parse HEAD); python3 - "$x" <<'EOF'\n${body}\nEOF`,
        `while read -r f; do python3 - "$f" <<'EOF'\n${body}\nEOF\ndone < files.txt`,
        `for f in $(ls *.json); do echo $f; done; python3 - <<'EOF'\n${body}\nEOF`,
        `f() { python3 - "$1" <<'EOF'\n${body}\nEOF\n}`,
        `(cd sub && python3 - "$PWD" <<'EOF'\n${body}\nEOF\n)`,
        `python3 - *.json <<'EOF'\n${body}\nEOF`,
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('still asks about a file a substitution or a pipe feeds an interpreter that the line does not name literally', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = ['cat $(ls held*) | python3', 'F=$(cat held*); echo "$F" | python3', 'python3 < <(cat held*)', 'ls | cat $F | python3 - "$x"'];
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('ask', commands.length));
    });
  });

  it.effect('reads the whole input for an interpreter given a file descriptor, `--` and `-`, or a path of the input in another spelling as its script', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const body = "open('.claude/settings.json', 'w')";

      const commands = [
        `echo "${body}" | python3 //dev/stdin`,
        `echo "${body}" | python3 /dev/./stdin`,
        `echo "${body}" | python3 -- -`,
        `echo "${body}" | node -- -`,
        'python3 /dev/fd/3 3< held.py',
        'exec 3< held.py; python3 /dev/fd/3',
        'python3 /proc/thread-self/fd/0 < held.py',
        'python3 /proc/self/fd/3 3< held.py',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('reads the output of a command substitution as the input of an interpreter its text feeds', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [`printf '%s' "$(cat held.py)" | python3`, 'echo "$(<held.py)" | python3', 'python3 <<< "$(cat held.py)"', 'python3 <<EOF\n$(cat held.py)\nEOF', 'X=$(cat held.py); echo "$X" | python3', 'echo `cat held.py` | python3'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('asks about a file an operand or redirection feeds an interpreter that the line does not name literally', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = ['F=held.py; cat $F | python3', 'cat held* | python3', 'cat h?ld.py | python3', 'cat {held,none}.py | python3', 'python3 < held*', 'cat ~held/x.py | python3'];
      const found = yield* outcomes(list, project.root, commands);
      const named = yield* outcomes(list, project.root, ['cat held.py | python3', 'cat clean.py | python3', 'python3 < clean.py']);

      assert.deepStrictEqual(found, Array.replicate('ask', commands.length));
      assert.deepStrictEqual(named, ['refuse', 'allow', 'allow']);
    });
  });
});
