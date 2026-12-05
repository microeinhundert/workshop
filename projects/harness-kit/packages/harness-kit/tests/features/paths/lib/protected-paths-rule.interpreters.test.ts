import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration whose `protected-paths` entry keeps shell writes off the secrets folder, the master key and the
 * environment files.
 */
const PROTECTED_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/**', 'config/master.key', '.env*'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * The files a project holds for the interpreter runs: scripts that name a protected path, and scripts that do not.
 */
const SCRIPTS = {
  'clean.mjs': "console.log('hello');\n",
  'clean.py': "print('hello')\n",
  'edit.mjs': "import { writeFileSync } from 'node:fs';\nwriteFileSync('secrets/token', 'x');\n",
  'edit.py': "open('config/master.key', 'w').write('k')\n",
  'env.py': "open('.env.local', 'a').write('X=1')\n",
  'tools/edit.py': "open('../config/master.key', 'w').write('k')\n",
  'tools/only.py': "open('../config/master.key', 'w').write('k')\n",
};

layer(SESSION_STATE_LAYER)('protected-paths over a script an interpreter runs', (it) => {
  it.effect.each([
    {
      commands: ['python3 edit.py', 'node edit.mjs', 'python3 env.py', 'cd . && node edit.mjs', 'sudo python3 edit.py', 'python3 -u edit.py'],
      family: 'a script file that names a protected path',
    },
    {
      commands: [`python3 -c "open('config/master.key', 'w').write('k')"`, `node -e "require('fs').writeFileSync('secrets/token', 'x')"`, `perl -e 'open F, ">", ".env"'`, `ruby -e 'File.write("secrets/a/b", "{}")'`],
      family: 'inline code that names a protected path',
    },
    {
      commands: [
        "python3 - <<'EOF'\nopen('config/master.key', 'w').write('k')\nEOF",
        "node <<'EOF'\nrequire('fs').writeFileSync('secrets/token', 'x')\nEOF",
        `echo "open('.env', 'w')" | python3`,
        `python3 <<< "open('secrets/t', 'w')"`,
        `printf "open('.env')" | python3 -`,
      ],
      family: 'a heredoc, a here-string or a pipe into an interpreter whose code names a protected path',
    },
    {
      commands: ['cp edit.py x.py && python3 x.py', 'mv edit.py x.py && python3 x.py', 'ln -s edit.py x.py && python3 x.py', 'cp edit.py tools/ && python3 tools/edit.py'],
      family: 'a script copied, moved or linked into place by the same command',
    },
    {
      commands: ['node < edit.mjs', 'cat edit.mjs | node', 'cat edit.py | python3 -', 'cat clean.py edit.py | python3', 'bash -c "python3 < edit.py"', "bash -c \"python3 <<'EOF'\nopen('.env', 'w')\nEOF\""],
      family: 'a script file or text fed to an interpreter as its input, also inside sh -c',
    },
    {
      commands: [
        `echo "open('.env', 'w')" | stdbuf -o0 python3`,
        `echo "open('.env', 'w')" | setsid python3`,
        'uv run python3 edit.py',
        'npx tsx edit.mjs',
        `echo "open('.env', 'w')" | xargs -0 python3 -c`,
        'xargs -a edit.py python3',
        `python3 <<< "print(1)"; node <<< "require('fs').writeFileSync('secrets/t', 'x')"`,
      ],
      family: 'an interpreter behind a prefix program or supplied by xargs, or one of several runs on a line',
    },
    {
      commands: ['uv run edit.py', 'pipx run edit.py', 'uv run --directory tools python3 only.py', "npx -c 'python3 edit.py'", 'find . -exec python3 edit.py {} +', 'strace -o secrets/trace true', 'time --output=config/master.key ls'],
      family: 'a script a launcher runs as Python, a script in the folder a launcher moves to, a script of npx -c or find -exec, or a file strace or time writes',
    },
    {
      commands: [`printf "open('config/master.key', 'w')" > x.py && python3 x.py`, "cat > x.py <<'EOF'\nopen('secrets/t', 'w')\nEOF\npython3 x.py"],
      family: 'a script the same command writes, which cannot be read yet',
    },
  ])('refuses $family', ({ commands }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG, SCRIPTS);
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
        'python3 -m http.server',
        'node < clean.mjs',
        'cat clean.py | python3',
        'cp clean.py x.py && python3 x.py',
        "echo 'see config/master.key'; node --test",
        "printf 'see secrets/token'; python3",
        'python3 < clean.py; cat edit.py',
        'python3 -u clean.py /dev/zero',
      ],
      family: 'a script, inline code or input that names no protected path, or a script that cannot be read',
    },
  ])('lets through $family', ({ commands }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('asks when a stage that may transform text feeds an interpreter that reads its code from its input', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, ['echo cHJpbnQoMSk= | base64 -d | python3', 'echo abc | rev | node', 'echo hi | cat | python3']);

      assert.deepStrictEqual(found, ['ask', 'ask', 'allow']);
    });
  });

  it.effect('resolves the script from the folder the command runs in', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(PROTECTED_CONFIG, {
        'tools/edit.py': "open('../config/master.key', 'w')\n",
      });

      const list = yield* projectPolicies(project);
      const found = yield* outcomes(list, project.root, ['cd tools && python3 edit.py', 'python3 tools/edit.py']);

      assert.deepStrictEqual(found, ['refuse', 'refuse']);
    });
  });

  it.effect('names the interpreter, what it matched and where, and gives the configured hint', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          policies: [
            {
              id: 'secret-writes',
              options: {
                hint: 'Ask the user to change the file by hand.',
                paths: ['config/master.key'],
              },
              use: 'protected-paths',
            },
          ],
        },
        SCRIPTS,
      );

      const list = yield* projectPolicies(project);
      const script = yield* answerTo(list, bashIn(project.root, 'python3 edit.py'));
      const inline = yield* answerTo(list, bashIn(project.root, `python3 -c "open('config/master.key')"`));

      assert.include(script, 'python3');
      assert.include(script, 'edit.py');
      assert.include(script, 'config/master.key');
      assert.include(inline, 'inline code');
      assert.include(script, 'Ask the user to change the file by hand.');
    });
  });

  it.effect("lets a person's override through with a note, and nothing the agent writes in the command", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          policies: [
            {
              id: 'secret-writes',
              options: {
                paths: ['config/master.key'],
              },
              override: {
                env: 'HARNESS_ALLOW_SECRET_WRITE',
              },
              use: 'protected-paths',
            },
          ],
        },
        SCRIPTS,
      );

      const strict = yield* projectPolicies(project);

      const loosened = yield* projectPolicies(project, {
        HARNESS_ALLOW_SECRET_WRITE: '1',
      });

      const refused = yield* outcomes(strict, project.root, ['HARNESS_ALLOW_SECRET_WRITE=1 python3 edit.py']);
      const noted = yield* answerTo(loosened, bashIn(project.root, 'python3 edit.py'));

      assert.deepStrictEqual(refused, ['refuse']);
      assert.include(noted, 'Override: the environment variable HARNESS_ALLOW_SECRET_WRITE lets through what Policy secret-writes refuses');
    });
  });
});
