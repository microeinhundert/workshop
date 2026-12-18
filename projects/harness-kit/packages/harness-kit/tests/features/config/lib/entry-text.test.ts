import { assert, layer } from '@effect/vitest';
import { Effect, Function, Option } from 'effect';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { hookInputOf } from '#src/features/testing/lib/hook-payloads.ts';
import { answerTo, bashIn, editIn, projectPolicies, protectedProject } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A `new-file` entry that refuses a migration under `db/` whose name carries no current timestamp, with the given
 * options and entry-level fields; it judges every name, since a temporary folder is no git repository.
 */
const stampedEntry = (fields: { readonly [Field in string]: string }, options: { readonly [Option in string]: string } = {}) => {
  return {
    id: 'stamped',
    options: {
      exemptTrackedByGit: false,
      glob: 'db/*.rb',
      nameRegex: '^([0-9]{14})_',
      ...options,
    },
    use: 'new-file',
    ...fields,
  };
};

/**
 * A configuration with one {@link stampedEntry} that carries the given entry-level fields.
 */
const stamped = (fields: { readonly [Field in string]: string }) => {
  return {
    policies: [stampedEntry(fields)],
  };
};

/**
 * A Bash command that writes a migration whose timestamp lies in the past.
 */
const STALE_WRITE = 'echo x > db/19990101000000_old.rb';

layer(SESSION_STATE_LAYER)('the text an entry gives its refusals', (it) => {
  it.effect("an entry's hint replaces the fix and keeps the kit's reason, with the Bash call's command filled in", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        stamped({
          hint: 'Ask in #platform before running `{command}`.',
        }),
      );

      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, bashIn(project.root, STALE_WRITE));

      assert.include(answer, 'carries the timestamp 19990101000000');
      assert.include(answer, `Fix: Ask in #platform before running \`${STALE_WRITE}\`.`);
      assert.notInclude(answer, 'Name the file with the current UTC time');
    });
  });

  it.effect("an edit's file fills {path}, and the branch the working copy is on fills {branch}", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        stamped({
          hint: 'Do not create {path} on {branch}.',
        }),
      );

      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, editIn(project.root, 'Write', `${project.root}/db/19990101000000_old.rb`));

      assert.include(answer, `Fix: Do not create ${project.root}/db/19990101000000_old.rb on main.`);
    });
  });

  it.effect('a ruleDoc is named after the fix, with or without a hint', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        stamped({
          ruleDoc: 'docs/harness.md',
        }),
      );

      const list = yield* projectPolicies(project);
      const answer = yield* answerTo(list, bashIn(project.root, STALE_WRITE));

      assert.include(answer, 'Name the file with the current UTC time');
      assert.include(answer, 'See docs/harness.md.');
    });
  });

  it.effect("a Policy's own hint option wins over the entry's hint for its case, and the entry's hint covers the rest", () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject({
        policies: [
          stampedEntry(
            {
              hint: 'Entry-level fix.',
            },
            {
              hint: 'Policy-level fix.',
            },
          ),
          {
            ...stampedEntry({
              hint: 'Entry-level fix for logs.',
            }),
            id: 'stamped-logs',
            options: {
              exemptTrackedByGit: false,
              glob: 'logs/*.log',
              nameRegex: '^([0-9]{14})_',
            },
          },
        ],
      });

      const list = yield* projectPolicies(project);
      const own = yield* answerTo(list, bashIn(project.root, STALE_WRITE));
      const other = yield* answerTo(list, bashIn(project.root, 'echo x > logs/19990101000000_old.log'));

      assert.include(own, 'Fix: Policy-level fix.');
      assert.notInclude(own, 'Entry-level fix.');
      assert.include(other, 'Fix: Entry-level fix for logs.');
    });
  });

  it.effect('a hint with a placeholder no Policy fills fails the configuration, naming it', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        stamped({
          hint: 'Run {nothing} first.',
        }),
      );

      const list = yield* projectPolicies(project);
      const verdict = yield* dispatchHook(list.policies, hookInputOf('SessionStart'));

      assert.include(Option.getOrElse(verdict.context, Function.constant('')), 'the hint of stamped names {nothing}');
    });
  });
});
