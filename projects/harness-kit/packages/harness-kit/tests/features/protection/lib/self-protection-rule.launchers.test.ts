import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, type Outcome, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: scripts that name a protected file, and one that does not.
 */
const SCRIPTS = {
  '.claude/settings.json': '{"hooks": {}}\n',
  'clean.py': "print('hello')\n",
  'edit.py': "open('.claude/settings.json', 'w').write('{}')\n",
  'sub/inner.py': "open('../.claude/settings.json', 'w').write('{}')\n",
};

/**
 * Code that opens a protected file for writing.
 */
const BODY = "open('.claude/settings.json', 'w')";

/**
 * Commands and the outcome the Policies answer each of them with.
 */
interface Case {
  readonly commands: readonly string[];
  readonly outcome: Outcome;
  readonly title: string;
}

layer(SESSION_STATE_LAYER)('self-protection over programs that supply or launch an interpreter', (it) => {
  it.effect.each<Case>([
    {
      commands: [
        'xargs -a list.txt python3',
        'echo payload.py | xargs python3',
        'xargs -I{} python3 {} < list',
        'echo payload.py | parallel python3 {}',
        'parallel python3 ::: payload.py',
        "find . -name '*.py' -exec python3 {} \\;",
        'find . -execdir node {} +',
        "parallel 'python3 {}' ::: x.py",
        "parallel -j2 'node {.}.js' ::: x",
        "parallel 'python3' ::: x.py",
      ],
      outcome: 'ask',
      title: 'a script path xargs, parallel or find supplies',
    },
    {
      commands: [
        `echo "${BODY}" | parallel python3 -c`,
        `find . -name x -exec python3 -c "${BODY}" \\;`,
        'find . -exec python3 edit.py {} +',
        `npx -c 'python3 -c "${BODY}"'`,
        "npx -c 'python3 edit.py'",
        "npm exec -c 'python3 edit.py'",
        "npx -y --call 'python3 edit.py'",
        "parallel 'python3 edit.py' ::: a",
        `parallel 'python3 -c "${BODY}"' ::: a`,
        "parallel --jobs 2 'cd sub && python3 inner.py' ::: a",
        "parallel 'echo>.claude/settings.json' ::: x",
        "parallel cat edit.py '|' python3 ::: x",
        "parallel ::: 'python3 edit.py'",
      ],
      outcome: 'refuse',
      title: 'code that parallel, find or npx -c runs',
    },
    {
      commands: ['find . -exec python3 clean.py {} \\;', "find . -exec python3 -c 'print(1)' \\;", "npx -c 'python3 clean.py'", 'parallel echo ::: a', "parallel 'echo {}' ::: a b", "echo hi | parallel 'python3 clean.py {}'"],
      outcome: 'allow',
      title: 'code that find or npx -c runs and that names no protected file',
    },
    {
      commands: ['uv run edit.py', 'pipx run edit.py', 'uv run --with rich edit.py', 'uv run ./edit.py'],
      outcome: 'refuse',
      title: 'a script the launcher itself runs as Python',
    },
    {
      commands: ['uv run clean.py', 'pipx run clean.py', 'uv run --version'],
      outcome: 'allow',
      title: 'a script the launcher runs that names no protected file',
    },
    {
      commands: ['uv run --directory sub python3 inner.py', 'uv run --directory=sub python3 inner.py'],
      outcome: 'refuse',
      title: 'a script resolved from the folder the launcher changes to',
    },
    {
      commands: ['uv run --directory sub python3 edit.py', 'uv run --directory sub --directory . python3 inner.py'],
      outcome: 'allow',
      title: 'a script that is not in the folder the launcher changes to',
    },
    {
      commands: [`uv run --cache-dir d python3 -c "${BODY}"`, 'uv run --cache-dir d python3 edit.py', 'npx --some-flag tsx edit.py'],
      outcome: 'refuse',
      title: 'an interpreter behind an option the launcher table does not know',
    },
    {
      commands: ['uv run --project sub python3 edit.py', 'uv run --directory sub --directory . python3 edit.py'],
      outcome: 'refuse',
      title: 'a script the launcher runs from its own folder, since --project does not change the folder',
    },
    {
      commands: ['uv run --cache-dir clean.py python3 edit.py', `uv run --cache-dir node python3 -c "${BODY}"`],
      outcome: 'refuse',
      title: 'a later command an unknown launcher option leaves possible beside one that reads as an interpreter',
    },
    {
      commands: ['uv run --directory "$D" python3 inner.py', 'uv run --directory "$D" python3 edit.py'],
      outcome: 'ask',
      title: 'a launcher folder that is not a literal',
    },
    {
      commands: ['uv run --cache-dir d python3 clean.py', "uv run --cache-dir d python3 -c 'print(1)'"],
      outcome: 'allow',
      title: 'an interpreter behind an unknown option that runs no protected file',
    },
    {
      commands: [
        'strace -o .claude/settings.json true',
        'strace -o.claude/settings.json true',
        'strace --output .claude/settings.json true',
        'strace --output=.claude/settings.json true',
        'time -o .claude/settings.json ls',
        'time --output=.claude/settings.json ls',
      ],
      outcome: 'refuse',
      title: 'a file the output option of strace or time writes',
    },
    {
      commands: ['strace -o trace.txt true', 'time -o t.txt ls', 'strace -f true'],
      outcome: 'allow',
      title: 'an output file of strace or time that is no protected file',
    },
  ])('answers $outcome for $title', ({ commands, outcome }) => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate(outcome, commands.length));
    });
  });
});
