import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { screenTags } from '#tests/helpers/command-screening.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The tags of the Decisions of a preset for each line.
 */
const tagsOf = (preset: 'django-db' | 'prisma-db' | 'rails-db', lines: readonly string[]) => {
  return screenTags(
    {
      preset,
    },
    lines,
  );
};

layer(SESSION_STATE_LAYER)('The destructive database presets', (it) => {
  it.effect('deny Rails and rake tasks that drop or reload a database, with flags before the task and at any position of a task list', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('rails-db', [
        'rails db:drop',
        'bin/rails db:drop',
        'bundle exec rake db:drop:all',
        'rake db:reset',
        'RAILS_ENV=test bin/rails db:reset',
        'rails db:migrate:reset',
        'bin/rails db:schema:load',
        'rake db:create db:drop',
        'git pull && bin/rails db:setup',
        'bundle exec rails -f Rakefile db:purge',
      ]);

      assert.deepStrictEqual(Array.dedupe(tags), ['Deny']);
    });
  });

  it.effect('allow other tasks, mentions and a task whose name only starts like a denied one', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('rails-db', ['bin/rails db:migrate', 'rake db:create', 'bundle exec rspec', 'git commit -m "rails db:drop no longer needed"', 'echo rails db:drop', 'bin/rails db:seed', 'rails db:drop_table_helper']);

      assert.deepStrictEqual(Array.dedupe(tags), ['Allow']);
    });
  });

  it.effect('see through wrappers: sh -c, zsh -ic, a group, nohup … & and exec', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('rails-db', ["sh -c 'bin/rails db:drop'", 'zsh -ic "bundle exec rake db:reset"', '{ bin/rails db:drop; }', 'nohup bin/rails db:drop &', 'exec bin/rails db:drop']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Deny', 'Deny', 'Deny']);
    });
  });

  it.effect('deny a Prisma reset and a push that loses data, through npx and pnpm, and allow a migration', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('prisma-db', ['npx prisma migrate reset', 'pnpm prisma db push --force-reset', 'prisma db push --accept-data-loss', 'npx prisma migrate dev']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Deny', 'Allow']);
    });
  });

  it.effect('deny a Django flush through python and allow a migration', () => {
    return Effect.gen(function* () {
      const tags = yield* tagsOf('django-db', ['python manage.py flush --no-input', './manage.py reset_db', 'django-admin flush', 'python3 manage.py migrate']);

      assert.deepStrictEqual(tags, ['Deny', 'Deny', 'Deny', 'Allow']);
    });
  });
});
