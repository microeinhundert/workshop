import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: scripts that name a protected file, and a script that does not.
 */
const SCRIPTS = {
  '.claude/settings.json': '{"hooks": {}}\n',
  'clean.py': "print('hello')\n",
  'edit.py': "open('.claude/settings.json', 'w').write('{}')\n",
  'held.py': "open('.claude/settings.json', 'w').write('{}')\n",
  'tools/edit.py': "open('../.claude/settings.json', 'w').write('{}')\n",
};

layer(SESSION_STATE_LAYER)('self-protection over where an interpreter run finds its code', (it) => {
  it.effect('resolves the source of a symbolic link from the folder of the link', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'tools/edit.py': "open('../harness.config.json', 'w')\n",
      });

      const list = yield* projectPolicies(project);

      const commands = [
        'ln -s edit.py tools/x.py && python3 tools/x.py',
        'ln -sf edit.py tools/x.py && python3 tools/x.py',
        'ln --symbolic edit.py tools/x.py && python3 tools/x.py',
        'ln -s edit.py tools/ && python3 tools/edit.py',
        'cd tools && ln -s edit.py x.py && python3 x.py',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('resolves the files that reach an interpreter as its input from the folder of each command', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'edit.py': "print('clean')\n",
        'tools/clean.py': "print('clean')\n",
        'tools/edit.py': "open('../harness.config.json', 'w')\n",
      });

      const list = yield* projectPolicies(project);

      const refused = yield* outcomes(list, project.root, ['cd tools && python3 < edit.py', 'cd tools && cat edit.py | python3', 'cd tools; python3 - < edit.py', '(cd tools && python3 < edit.py)']);
      const allowed = yield* outcomes(list, project.root, ['cd tools && python3 < clean.py', 'cd tools && cat clean.py | python3', 'python3 < edit.py', 'cat edit.py | python3']);

      assert.deepStrictEqual(refused, Array.replicate('refuse', 4));
      assert.deepStrictEqual(allowed, Array.replicate('allow', 4));
    });
  });

  it.effect('reads the input of an interpreter that a nested script of sh -c, bash -c or eval feeds it', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        "bash -c \"python3 <<'EOF'\nopen('.claude/settings.json', 'w')\nEOF\"",
        'sh -c "python3 < edit.py"',
        'bash -c "cat edit.py | python3"',
        `bash -c "python3 <<< \\"open('.claude/settings.json', 'w')\\""`,
        `eval "python3 <<< \\"open('.claude/settings.json', 'w')\\""`,
        `bash -c "echo \\"open('.claude/settings.json', 'w')\\" | python3"`,
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('lets through a name that only another command of the line holds, since no code of the interpreter names it', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        "echo 'see harness.config.json'; node --test",
        "printf 'see .claude/settings.json'; python3",
        "echo 'see .claude/settings.json' && python3 -",
        "cat <<'EOF'\nsee .claude/settings.json\nEOF\npython3",
        "python3 <<< 'print(1)'; echo '.claude/settings.json'",
        "python3 - <<'EOF'\nprint(1)\nEOF\necho '.claude/settings.json'",
        "echo '.claude/settings.json' | cat; python3",
        'python3 < clean.py; cat edit.py',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('reads the input an enclosing command or an earlier stage hands an interpreter nested in a group, subshell, branch, loop or function', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const body = "open('.claude/settings.json', 'w')";

      const commands = [
        `{ node; } <<EOF\n${body}\nEOF`,
        `cat <<EOF | { node; }\n${body}\nEOF`,
        `( python3 ) <<EOF\n${body}\nEOF`,
        `if true; then python3; fi <<EOF\n${body}\nEOF`,
        `while true; do python3; done <<EOF\n${body}\nEOF`,
        `f() { python3; }; f <<EOF\n${body}\nEOF`,
        `exec <<EOF\n${body}\nEOF\npython3`,
        `echo "${body}" | (python3)`,
        `echo "${body}" | { python3; }`,
        'cat edit.py | (python3)',
        'python3 < edit.py | cat',
        '{ python3; } < edit.py',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('lets through a nested interpreter when nothing the line could feed it names a protected file', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = ['{ python3; }; echo hi', '(cd tools && node)', '{ node; } <<EOF\nconsole.log(1)\nEOF', 'f() { python3; }; echo hi', 'if true; then node --test; fi', '{ python3; } < clean.py'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('reads every echoed text of the line as the input of a nested interpreter, since the tree does not say what feeds it', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        "{ python3; }; echo '.claude/settings.json'",
        "echo '.claude/settings.json'; (cd tools && node)",
        "{ node; } <<EOF\nconsole.log(1)\nEOF\necho '.claude/settings.json'",
        "echo '.claude/settings.json' | cat; { python3; }",
        "echo '.claude/settings.json'; if true; then node --test; fi",
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('reads the whole line as the input of an interpreter whose feed the syntax tree does not state in its simplest shape', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const body = "open('.claude/settings.json', 'w')";

      const commands = [
        `{ echo "${body}"; } | python3`,
        `( echo "${body}" ) | python3`,
        `if true; then echo "${body}"; fi | python3`,
        `for i in 1; do echo "${body}"; done | python3`,
        `case a in a) echo "${body}";; esac | python3`,
        `{ cat <<E1\n${body}\nE1\n} | python3`,
        `f() { echo "${body}"; }; f | python3`,
        '{ cat held.py; } | python3',
        '(cat held.py) | python3',
        `echo "${body}" | { cat; } | python3`,
        'cat held.py | (cat) | python3',
        'cat < held.py | python3',
        `sh -c 'python3' <<E1\n${body}\nE1`,
        `bash -c 'python3' <<< "${body}"`,
        `echo "${body}" | bash -c python3`,
        `echo "${body}" | sh -c 'python3'`,
        `eval python3 <<< "${body}"`,
        `python3 < <(echo "${body}")`,
        'python3 < <(cat held.py)',
        'cat <(cat held.py) | python3',
        'head -100 held.py | python3',
        'python3 /dev/stdin < held.py',
        `echo "${body}" | node /dev/stdin`,
        `echo "${body}" | python3 /dev/fd/0`,
        `echo "${body}" | python3 -`,
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(
        Array.filter(Array.zip(commands, found), ([, outcome]) => {
          return outcome !== 'refuse';
        }),
        [],
      );
    });
  });

  it.effect('keeps the precise input for a reader that is a top-level command after echo, printf and cat commands only', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        "echo 'see harness.config.json'; node --test",
        "echo '.claude/settings.json'; node --test",
        "echo '.claude/settings.json' | cat; python3 clean.py",
        "echo 'print(1)' | python3; echo '.claude/settings.json'",
        "echo 'print(1)' | cat | python3; echo '.claude/settings.json'",
        'cat clean.py | python3; cat edit.py',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('treats a file the same command writes as the script it feeds an interpreter as the whole command', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const body = "open('.claude/settings.json', 'w')";

      const refused = yield* outcomes(list, project.root, [`cat > x.py <<'EOF'\n${body}\nEOF\npython3 < x.py`, `cat > x.py <<'EOF'\n${body}\nEOF\ncat x.py | python3`, `printf "${body}" > x.py && python3 - < x.py`]);
      const allowed = yield* outcomes(list, project.root, ["cat > x.py <<'EOF'\nprint(1)\nEOF\npython3 < x.py", "cat > x.py <<'EOF'\nprint(1)\nEOF\ncat x.py | python3", 'python3 < clean.py']);

      assert.deepStrictEqual(refused, Array.replicate('refuse', 3));
      assert.deepStrictEqual(allowed, Array.replicate('allow', 3));
    });
  });

  it.effect('lets through a script run by its absolute path whose text names no protected file', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG);

      const scratch = yield* temporaryDirectory({
        'task/script.py': "import json\nprint(json.dumps({'ok': True}))\n",
      });

      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, [`python3 ${scratch}/task/script.py`, `python3 -u ${scratch}/task/script.py arg`]);

      assert.deepStrictEqual(found, ['allow', 'allow']);
    });
  });
});
