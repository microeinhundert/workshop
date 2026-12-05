import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, pipe, String } from 'effect';

import { outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration whose `protected-paths` entry holds the glob shapes code names a path by: a file-name prefix, an
 * extension, a brace group, a character class, a folder and a plain path.
 */
const GLOB_FORMS_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['.env*', '**/*.pem', 'a/{b,c}/*.json', 'keys/id_[rd]sa', 'secrets/**', 'config/master.key'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * A configuration with a glob of more brace alternatives than a guard reads (2^9 = 512).
 */
const MANY_ALTERNATIVES_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}/x'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * A configuration of globs whose wildcards, at the ends and in the middle, a long code could make a pattern backtrack
 * on, and of a lone bracket.
 */
const WILDCARDS_CONFIG = {
  policies: [
    {
      id: 'secret-writes',
      options: {
        paths: ['secrets/*.json', 'secrets/**/*.json', '**/*.pem', '**/*-*.pem', '*-*-*-*.pem', '*-*-*.pem', '**/a/**/a/**/b', 'lit[', '.env*'],
      },
      use: 'protected-paths',
    },
  ],
};

/**
 * The longest the decisions over the long codes below may take together: the 20 s a hook has before Claude Code gives up
 * on it. A matcher that reads each character a few times needs a second or two, so no machine under load comes near the
 * bound, and a pattern that backtracks overshoots it by orders of magnitude, whatever the machine.
 */
const MOST_DECISION = Duration.seconds(20);

/**
 * The longest the test itself may run, so that its own bound above is the one that fails first.
 */
const MOST_TEST = Duration.seconds(60);

layer(SESSION_STATE_LAYER)('protected-paths over the text that names a protected path in interpreter code', (it) => {
  it.effect('refuses code that names a path each glob shape matches', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(GLOB_FORMS_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        `python3 -c "open('.env', 'w')"`,
        `python3 -c "open('.env.local')"`,
        `python3 -c "open('app/.env.production', 'w')"`,
        `python3 -c "open('certs/server.pem', 'w')"`,
        `python3 -c "open('server.pem')"`,
        `python3 -c "open('a/b/x.json', 'w')"`,
        `python3 -c "open('a/c/y.json')"`,
        `python3 -c "open('keys/id_rsa', 'w')"`,
        `python3 -c "open('keys/id_dsa')"`,
        `python3 -c "open('secrets/t', 'w')"`,
        `python3 -c "open('config/master.key')"`,
        `node -e "fs.readFileSync('master.key')"`,
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('lets through code that only holds a variable, a member or an extension a glob shares by accident', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(GLOB_FORMS_CONFIG);
      const list = yield* projectPolicies(project);

      const commands = [
        'node -e "console.log(process.env.HOME)"',
        `python3 -c "import os; print(os.environ['HOME'])"`,
        'node -e "console.log(import.meta.env.MODE)"',
        `node -e "console.log(JSON.parse(fs.readFileSync('package.json', 'utf8')))"`,
        `python3 -c "open('other/x.json')"`,
        `python3 -c "open('keys/id_ed25519')"`,
        'node -e "console.log(cert.pem.length)"',
        `python3 -c "import json; print(json.dumps({}))"`,
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('refuses every interpreter run with code when a glob has more alternatives than a guard reads', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(MANY_ALTERNATIVES_CONFIG);
      const list = yield* projectPolicies(project);

      const refused = yield* outcomes(list, project.root, [`python3 -c "print(1)"`, "python3 <<'EOF'\nprint(1)\nEOF", `node -e "1"`]);
      const allowed = yield* outcomes(list, project.root, ['python3 --version', 'node', 'echo hi']);

      assert.deepStrictEqual(refused, Array.replicate('refuse', 3));
      assert.deepStrictEqual(allowed, Array.replicate('allow', 3));
    });
  });

  it.effect('reads the input an enclosing command or an earlier stage hands a nested interpreter', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(GLOB_FORMS_CONFIG);
      const list = yield* projectPolicies(project);

      const refused = yield* outcomes(list, project.root, ["{ node; } <<EOF\nopen('.env', 'w')\nEOF", `echo "open('secrets/t', 'w')" | (python3)`, "f() { python3; }; f <<EOF\nopen('config/master.key')\nEOF", "exec <<EOF\nopen('.env')\nEOF\npython3"]);
      const allowed = yield* outcomes(list, project.root, ["echo 'see .env'; node --test", "python3 <<EOF\nprint(1)\nEOF\necho '.env'", '{ python3; } <<EOF\nprint(1)\nEOF']);
      const whole = yield* outcomes(list, project.root, ["echo 'see .env'; { node; }", "{ python3; } <<EOF\nprint(1)\nEOF\necho '.env'"]);

      assert.deepStrictEqual(refused, Array.replicate('refuse', 4));
      assert.deepStrictEqual(allowed, Array.replicate('allow', 3));
      assert.deepStrictEqual(whole, Array.replicate('refuse', 2));
    });
  });

  it.effect('reads a wildcard as any file-name character but a quote, a newline and a slash', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(WILDCARDS_CONFIG);
      const list = yield* projectPolicies(project);

      const refused = yield* outcomes(list, project.root, [`python3 -c "open('secrets/my file.json', 'w')"`, `python3 -c "open('secrets/ключ.json')"`, `python3 -c "open('secrets/a,b.json')"`, `python3 -c "open('secrets/x/my file.json')"`]);
      const allowed = yield* outcomes(list, project.root, [`python3 -c "open('secrets/x/y', 'w'); open('z.json')"`, `python3 -c "print('secrets/', 'a.json')"`, 'node -e "console.log(process.env.HOME, cert.pem.length)"', 'node -e "console.log(obj?.env)"']);

      assert.deepStrictEqual(refused, Array.replicate('refuse', 4));
      assert.deepStrictEqual(allowed, Array.replicate('allow', 4));
    });
  });

  it.effect('reads a lone bracket of a glob as itself and `?` before a name as no start of it', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(WILDCARDS_CONFIG);
      const list = yield* projectPolicies(project);

      const refused = yield* outcomes(list, project.root, [`python3 -c "open('lit[')"`]);
      const allowed = yield* outcomes(list, project.root, [`python3 -c "open('lit')"`, 'node -e "console.log(obj?.env)"']);

      assert.deepStrictEqual(refused, ['refuse']);
      assert.deepStrictEqual(allowed, ['allow', 'allow']);
    });
  });

  it.effect(
    'decides on a long code within a bound, whatever its wildcards and its characters',
    () => {
      return Effect.gen(function* () {
        const base64 = pipe('Qk9yaW5nQmFzZTY0Ly8rK0FiQ2RFZkdoSWpLbE1uT3BRclN0VXZXeFl6MDEyMzQ1Njc4OQ', String.repeat(16_000));
        const dashes = pipe('a-', String.repeat(50_000));
        const folders = pipe('secrets/', String.repeat(125_000));
        const hyphens = pipe('-', String.repeat(1_000_000));
        const repeated = pipe('a/', String.repeat(500_000));

        const project = yield* protectedProject(WILDCARDS_CONFIG, {
          'blob.py': `x = '${base64}'\n`,
          'dashes.py': `x = '${dashes}'\n`,
          'folders.py': `x = '${folders}'\n`,
          'hyphens.py': `x = '${hyphens}.pem'\n`,
          'repeated.py': `x = '${repeated}b'\n`,
        });

        const list = yield* projectPolicies(project);
        const started = performance.now();
        const found = yield* outcomes(list, project.root, ['python3 blob.py', 'python3 dashes.py', 'python3 folders.py', 'python3 hyphens.py', 'python3 repeated.py']);
        const elapsed = performance.now() - started;

        assert.deepStrictEqual(found.length, 5);
        assert.isBelow(elapsed, Duration.toMillis(MOST_DECISION));
      });
    },
    Duration.toMillis(MOST_TEST),
  );

  it.effect('treats a file the same command writes as the script it feeds an interpreter as the whole command', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(GLOB_FORMS_CONFIG);
      const list = yield* projectPolicies(project);

      const refused = yield* outcomes(list, project.root, ["cat > x.py <<'EOF'\nopen('secrets/t', 'w')\nEOF\npython3 < x.py", "cat > x.py <<'EOF'\nopen('secrets/t', 'w')\nEOF\ncat x.py | python3"]);
      const allowed = yield* outcomes(list, project.root, ["cat > x.py <<'EOF'\nprint(1)\nEOF\npython3 < x.py"]);

      assert.deepStrictEqual(refused, ['refuse', 'refuse']);
      assert.deepStrictEqual(allowed, ['allow']);
    });
  });
});
