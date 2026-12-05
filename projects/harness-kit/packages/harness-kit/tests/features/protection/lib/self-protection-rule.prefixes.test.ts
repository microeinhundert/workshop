import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_CONFIG, outcomes, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The files a project holds for the interpreter runs: a script that names a protected file, and one that does not.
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

layer(SESSION_STATE_LAYER)('self-protection over an interpreter behind a prefix program', (it) => {
  it.effect('refuses an interpreter that reads guarded code behind a prefix program the shell walk unwraps', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        `echo "${BODY}" | stdbuf -o0 python3`,
        `echo "${BODY}" | stdbuf -o 0 python3`,
        `echo "${BODY}" | setsid python3`,
        `echo "${BODY}" | ionice -c3 python3`,
        `echo "${BODY}" | ionice -c 2 -n 4 python3`,
        `echo "${BODY}" | chrt -f 10 python3`,
        `echo "${BODY}" | taskset -c 0 python3`,
        `echo "${BODY}" | taskset 0x1 python3`,
        `echo "${BODY}" | strace -f -o trace.txt python3`,
        `echo "${BODY}" | busybox nohup python3`,
        `echo "${BODY}" | uv run python3`,
        `echo "${BODY}" | uv run --with rich python3`,
        'stdbuf -o0 python3 < edit.py',
        `ionice -c3 python3 -c "${BODY}"`,
        `uv run python3 -c "${BODY}"`,
        'uv run python3 edit.py',
        'npx tsx edit.py',
        `npx -y tsx -e "${BODY}"`,
        `echo "${BODY}" | npx tsx`,
        'strace -f python3 edit.py',
        `taskset -c 1 node -e "${BODY}"`,
        'chrt 10 python3 edit.py',
        'chrt -T 1 -P 2 -D 3 -d 0 python3 edit.py',
        'chrt --sched-deadline 3 --deadline 0 python3 edit.py',
        'chrt -R -f 10 python3 edit.py',
        'taskset -a -c 0 python3 edit.py',
        'taskset --all-tasks --cpu-list 0 python3 edit.py',
        'sudo -C 3 python3 edit.py',
        'doas -C doas.conf python3 edit.py',
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('lets through an interpreter behind a prefix program when no code names a protected file', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        'echo hi | stdbuf -o0 python3',
        'echo hi | setsid python3',
        'ionice -c3 python3 clean.py',
        'uv run python3 clean.py',
        'uv run python3 --version',
        'uv pip install requests',
        'npx tsx --version',
        'env -C sub python3 edit.py',
        'sudo -D sub python3 edit.py',
        'strace -f python3 -c "print(1)"',
        'node --version',
        "echo hi | node -e 'console.log(1)'",
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });

  it.effect('reads the input of an interpreter that xargs or a coproc supplies', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        `echo "${BODY}" | xargs -0 python3 -c`,
        `echo "${BODY}" | xargs python3 -c`,
        `echo "${BODY}" | xargs -I{} node -e {}`,
        'xargs -a edit.py node',
        'xargs --arg-file=edit.py python3 -c',
        'xargs python3 -c < edit.py',
        `coproc node; echo "${BODY}" >&"\${COPROC[1]}"`,
        `coproc python3 { :; }; echo "${BODY}" >&"\${COPROC[1]}"`,
        `coproc PY { python3; }; echo "${BODY}" >&"\${PY[1]}"`,
        `coproc node; cat edit.py >&"\${COPROC[1]}"`,
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('refuse', commands.length));
    });
  });

  it.effect('asks about the code a named coproc compound runs or is written', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = [
        'coproc NAME { python3 edit.py; }',
        `coproc NAME { python3 -c "${BODY}"; }`,
        `coproc NAME { node; }; cat edit.py >&"\${NAME[1]}"`,
        `coproc NAME { stdbuf -o0 python3; }; cat edit.py >&"\${NAME[1]}"`,
        `coproc NAME { echo hi; python3; }; cat edit.py >&"\${NAME[1]}"`,
      ];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('ask', commands.length));
    });
  });

  it.effect('lets through xargs and a coproc that run no code naming a protected file', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(EMPTY_CONFIG, SCRIPTS);
      const list = yield* projectPolicies(project);

      const commands = ['echo hi | xargs python3 -c', 'echo hi | xargs node --version', 'echo hi | xargs echo', 'xargs python3 clean.py', 'echo hi | parallel python3 clean.py {}', 'coproc cat', 'coproc node --version'];

      const found = yield* outcomes(list, project.root, commands);

      assert.deepStrictEqual(found, Array.replicate('allow', commands.length));
    });
  });
});
