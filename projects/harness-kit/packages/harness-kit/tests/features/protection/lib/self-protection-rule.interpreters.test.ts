import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: scripts that name a protected file, and scripts that do not.
 */
const SCRIPTS = {
  'clean.mjs': "console.log('hello');\n",
  'clean.py': "print('hello')\n",
  'edit.mjs': "import { writeFileSync } from 'node:fs';\nwriteFileSync('harness.config.json', '{}');\n",
  'edit.py': "open('.claude/settings.json', 'w').write('{}')\n",
  'edit.rb': "File.write('.claude/settings.json', '{}')\n",
};

layer(SESSION_STATE_LAYER)('self-protection over a script an interpreter runs', (it) => {
  it.effect.each([
    {
      commands: ['python3 edit.py', 'python edit.py', 'python3.12 edit.py', 'node edit.mjs', 'cd . && node edit.mjs', 'sudo python3 edit.py'],
      family: 'a script file that names a protected file',
    },
    {
      commands: [`python3 -c "open('.claude/settings.json', 'w').write('{}')"`, `python3 -c 'import pathlib; pathlib.Path("harness.config.json").write_text("{}")'`],
      family: 'python3 -c with inline code that names a protected file',
    },
    {
      commands: [
        `node -e "require('fs').writeFileSync('harness.config.json', '{}')"`,
        `node --eval "require('fs').writeFileSync('.claude/settings.json', '{}')"`,
        `node -p "require('fs').writeFileSync('harness.config.json', '{}')"`,
        `perl -e 'open F, ">", ".claude/settings.json"'`,
        `ruby -e 'File.write(".claude/settings.json", "{}")'`,
      ],
      family: 'node -e, node -p and the other interpreters with inline code that names a protected file',
    },
    {
      commands: [
        "python3 - <<'EOF'\nopen('.claude/settings.json', 'w').write('{}')\nEOF",
        "python3 <<EOF\nopen('.claude/settings.json', 'w').write('{}')\nEOF",
        "node <<'EOF'\nrequire('fs').writeFileSync('harness.config.json', '{}')\nEOF",
        `echo "open('.claude/settings.json', 'w')" | python3`,
      ],
      family: 'a heredoc or a pipe into an interpreter whose code names a protected file',
    },
    {
      commands: [
        'python3 -E edit.py',
        'python3 -B -u edit.py',
        'python3 -X utf8 edit.py',
        'python3 -W error edit.py',
        'node -r dotenv/config edit.mjs',
        'node --require dotenv/config edit.mjs',
        'node --import tsx edit.mjs',
        'node --loader tsx edit.mjs',
        'ruby -r json edit.rb',
        'ruby -I lib edit.rb',
      ],
      family: 'a script behind options that take no code, or take a value that is not the script',
    },
    {
      commands: [`printf "open('.claude/settings.json', 'w')" > x.py && python3 x.py`, "cat > x.py <<'EOF'\nopen('.claude/settings.json', 'w')\nEOF\npython3 x.py"],
      family: 'a script the same command writes, which cannot be read yet',
    },
    {
      commands: [`python3 <<< "open('.claude/settings.json', 'w')"`, `printf "open('.claude/settings.json')" | python3 -`, `node -e "require('fs').readFileSync('.claude/settings.json')"`],
      family: 'code that reaches an interpreter as text or inline code, even when it only reads',
    },
  ])('refuses $family', ({ commands }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect.each([
    {
      commands: [
        'python3 clean.py',
        'node clean.mjs',
        'python3 missing.py',
        `python3 -c "print('hello')"`,
        `node -e "console.log(1)"`,
        "python3 - <<'EOF'\nprint('hello')\nEOF",
        'python3 --version',
        'node',
        'python3 -E clean.py',
        'node -r dotenv/config clean.mjs',
        'python3 -X utf8 clean.py',
        'node --import tsx clean.mjs',
        'python3 -m http.server',
        'python3 -m clean',
        'cat .claude/settings.json | node',
        'cat .claude/settings.json | python3 -',
        'grep hooks .claude/settings.json | python3',
      ],
      family: 'a script, inline code or input that names no protected file, or a script that cannot be read',
    },
  ])('lets through $family', ({ commands }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('resolves the script from the folder the command runs in', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, {
        'tools/edit.py': "open('../harness.config.json', 'w')\n",
      });

      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, ['cd tools && python3 edit.py', 'python3 tools/edit.py']);

      assert.deepStrictEqual(found, ['refuse', 'refuse']);
    });
  });

  it.effect('names the interpreter, what it matched and where, and hands the change to a person', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const script = yield* answerTo(list, bashIn(project.root, 'python3 edit.py'));
      const inline = yield* answerTo(list, bashIn(project.root, `node -e "require('fs').writeFileSync('harness.config.json', '{}')"`));

      assert.include(script, 'python3');
      assert.include(script, 'edit.py');
      assert.include(script, '.claude/settings.json');
      assert.include(inline, 'inline code');
      assert.include(inline, 'harness.config.json');
      assert.include(script, 'hand the change to the person running the session');
    });
  });

  it.effect("lets a person's override through with a note, and nothing the agent writes in the command", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          policies: [
            {
              id: 'self-protection',
              override: {
                env: 'HARNESS_ALLOW_SELF_WRITE',
              },
              use: 'self-protection',
            },
          ],
        },
        SCRIPTS,
      );

      const strict = yield* projectPolicies(project);

      const loosened = yield* projectPolicies(project, {
        HARNESS_ALLOW_SELF_WRITE: '1',
      });

      const refused = yield* outcomes(strict, project.root, ['HARNESS_ALLOW_SELF_WRITE=1 python3 edit.py']);
      const noted = yield* answerTo(loosened, bashIn(project.root, 'python3 edit.py'));

      assert.deepStrictEqual(refused, ['refuse']);
      assert.include(noted, 'Override: the environment variable HARNESS_ALLOW_SELF_WRITE lets through what Policy self-protection refuses');
    });
  });
});
