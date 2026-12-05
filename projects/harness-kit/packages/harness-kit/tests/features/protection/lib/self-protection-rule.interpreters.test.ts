import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { answerTo, bashIn, EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: scripts that name a protected file, and scripts that do not.
 */
const SCRIPTS = {
  '.claude/settings.json': '{"hooks": {}}\n',
  'clean.mjs': "console.log('hello');\n",
  'clean.py': "print('hello')\n",
  'edit.mjs': "import { writeFileSync } from 'node:fs';\nwriteFileSync('harness.config.json', '{}');\n",
  'edit.php': "<?php file_put_contents('.claude/settings.json', '{}');\n",
  'edit.py': "open('.claude/settings.json', 'w').write('{}')\n",
  'edit.rb': "File.write('.claude/settings.json', '{}')\n",
  'tools/edit.py': "open('../.claude/settings.json', 'w').write('{}')\n",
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
      commands: [
        `node --title t -e "require('fs').writeFileSync('.claude/settings.json','')"`,
        `ruby -E UTF-8 -e "File.write('.claude/settings.json','')"`,
        `node --frobnicate v -pe "require('fs').writeFileSync('harness.config.json','')"`,
        `python3 -X utf8 -c "open('.claude/settings.json', 'w')"`,
      ],
      family: 'inline code behind an option whose value is no script',
    },
    {
      commands: [
        'node --title t edit.mjs',
        'node --env-file .env edit.mjs',
        'node --frobnicate v edit.mjs',
        'ruby -E enc edit.rb',
        'ruby -C . edit.rb',
        'ts-node -P tsconfig.json edit.mjs',
        'tsx --tsconfig tsconfig.json edit.mjs',
        'bun --cwd . edit.mjs',
        'bun run edit.mjs',
        'bun --cwd . run edit.mjs',
        'tsx watch edit.mjs',
        'php -f edit.php',
        'php --frobnicate v edit.php',
        `php -R "file_put_contents('.claude/settings.json', '')"`,
        `php -B "file_put_contents('.claude/settings.json', '')"`,
        `php -E "file_put_contents('.claude/settings.json', '')"`,
      ],
      family: 'a script behind an option the tables do not know, bun run, tsx watch, or PHP code options',
    },
    {
      commands: [
        'cp edit.py x.py && python3 x.py',
        'mv edit.py x.py && python3 x.py',
        'ln -s edit.py x.py && python3 x.py',
        'cp edit.py tools/ && python3 tools/edit.py',
        'cp -t tools edit.py && python3 tools/edit.py',
        'cp edit.mjs x.mjs; cp x.mjs y.mjs; node y.mjs',
      ],
      family: 'a script copied, moved or linked into place by the same command',
    },
    {
      commands: ['node < edit.mjs', 'cat edit.mjs | node', 'cat edit.py | python3 -', 'cat clean.py edit.py | python3', 'cat -n edit.py | python3'],
      family: 'a script file fed to an interpreter as its input',
    },
    {
      commands: ['node --disable-warning X < edit.mjs', 'cat edit.mjs | node --watch-path .', "node --inspect-port 9230 <<'EOF'\nrequire('fs').writeFileSync('.claude/settings.json', '')\nEOF"],
      family: 'input behind an option the tables do not know, whose value may be no script',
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
        'node --title t clean.mjs',
        'ruby -E UTF-8 clean.py',
        'node < clean.mjs',
        'cat clean.py | python3',
        'cp clean.py x.py && python3 x.py',
        'bun run clean.mjs',
        'cat .claude/settings.json | node',
        'cat .claude/settings.json | python3 -',
        'grep hooks .claude/settings.json | python3',
        'python3 -u clean.py /dev/zero',
        'python3 < /dev/zero',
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
