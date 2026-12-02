import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option } from 'effect';

import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { complete, fieldsAnswer, fixesOf, PROJECTS, update, withFields } from '#tests/helpers/tracker-fields-world.ts';

layer(SESSION_STATE_LAYER)('tracker-fields per project', (it) => {
  it.effect('per project: LEG without estimate or sprint passes and blocks on the owner alone; HAPI passes; WH gets the same demands as HAP', () => {
    return Effect.gen(function* () {
      const leg = yield* fieldsAnswer(update('LEG-1'), [
        withFields(
          'LEG-1',
          {
            estimate: null,
            sprint: [],
          },
          {
            assignee: Option.none(),
          },
        ),
      ]);

      const hapi = yield* fieldsAnswer(update('HAPI-1'), [
        withFields('HAPI-1', {
          estimate: null,
          sprint: [],
        }),
      ]);

      const wh = yield* fieldsAnswer(update('WH-1'), [
        withFields(
          'WH-1',
          {
            estimate: null,
            sprint: [],
          },
          {
            assignee: Option.none(),
          },
        ),
      ]);

      assert.deepStrictEqual([fixesOf(leg.decision, 'LEG-1'), hapi.decision._tag, fixesOf(wh.decision, 'WH-1').length], [['  LEG-1: no owner → assign LEG-1 to the person who works on it'], 'Allow', 3]);
    }).pipe(withEnvironment({}));
  });

  it.effect('per project: an RS epic without an owner passes, without a body blocks on the body alone; an RS task gets three fixes; a HAP epic without an owner blocks', () => {
    return Effect.gen(function* () {
      const epic = Option.some({
        level: 1,
        name: 'Epic',
      });

      const rsEpic = yield* fieldsAnswer(update('RS-1'), [
        complete('RS-1', {
          assignee: Option.none(),
          type: epic,
        }),
      ]);

      const rsEpicNoBody = yield* fieldsAnswer(update('RS-2'), [
        complete('RS-2', {
          assignee: Option.none(),
          descriptionMd: '',
          type: epic,
        }),
      ]);

      const rsTask = yield* fieldsAnswer(update('RS-3'), [
        withFields(
          'RS-3',
          {
            estimate: null,
            sprint: [],
          },
          {
            assignee: Option.none(),
          },
        ),
      ]);

      const hapEpic = yield* fieldsAnswer(update('HAP-5'), [
        complete('HAP-5', {
          assignee: Option.none(),
          type: epic,
        }),
      ]);

      assert.deepStrictEqual(
        [rsEpic.decision._tag, fixesOf(rsEpicNoBody.decision, 'RS-2').length, fixesOf(rsTask.decision, 'RS-3').length, fixesOf(hapEpic.decision, 'HAP-5')],
        ['Allow', 1, 3, ['  HAP-5: no owner → assign HAP-5 to the person who works on it']],
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('per project: FB is held to nothing', () => {
    return Effect.gen(function* () {
      const { decision } = yield* fieldsAnswer(update('FB-1'), [
        withFields(
          'FB-1',
          {
            estimate: null,
            sprint: [],
          },
          {
            assignee: Option.none(),
            descriptionMd: '',
          },
        ),
      ]);

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('the user override file is deep-merged on top: it turns the HAP estimate off and the description off', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory();

      yield* writeFiles(home, {
        '.config/harness-kit/required-fields.json': '{ "defaults": { "description": false }, "projects": { "HAP": { "estimate": false } } }',
      });

      const options = {
        overrideFile: '~/.config/harness-kit/required-fields.json',
        projects: PROJECTS,
      };

      const issue = withFields(
        'HAP-1',
        {
          estimate: null,
        },
        {
          descriptionMd: '',
        },
      );

      const without = yield* fieldsAnswer(update('HAP-1'), [issue]);

      const overridden = yield* fieldsAnswer(update('HAP-1'), [issue], {
        options,
      }).pipe(
        withEnvironment({
          HOME: home,
        }),
      );

      assert.deepStrictEqual([fixesOf(without.decision, 'HAP-1').length, overridden.decision._tag], [2, 'Allow']);
    }).pipe(withEnvironment({}));
  });

  it.effect('a missing override file means no override; one that cannot be read or is not of the form fails the check, naming it', () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory();

      yield* writeFiles(home, {
        '.config/harness-kit/broken.json': '{ "defaults": { "estimate": "no" } }',
        '.config/harness-kit/folder.json/.keep': '',
      });

      /**
       * The check's answer with the given override file of the test's home folder.
       */
      const answerWith = (overrideFile: string) => {
        return fieldsAnswer(update('HAP-1'), [complete('HAP-1')], {
          options: {
            overrideFile,
            projects: PROJECTS,
          },
        }).pipe(
          withEnvironment({
            HOME: home,
          }),
        );
      };

      const missing = yield* answerWith('~/.config/harness-kit/missing.json');
      const broken = yield* answerWith('~/.config/harness-kit/broken.json').pipe(Effect.flip);
      const folder = yield* answerWith('~/.config/harness-kit/folder.json').pipe(Effect.flip);

      assert.strictEqual(missing.decision._tag, 'Allow');
      assert.include(broken.message, `the override file ${home}/.config/harness-kit/broken.json cannot be used`);
      assert.include(folder.message, `the override file ${home}/.config/harness-kit/folder.json cannot be used`);
    }).pipe(withEnvironment({}));
  });
});
