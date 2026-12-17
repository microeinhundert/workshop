import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkApps } from '#src/features/chatgpt/model/app-rules.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import { codesOf } from '#tests/helpers/check-snapshot.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * Checks a `.app.json` that holds the given content.
 */
const checkContent = (content: SnapshotContent, target: Target = 'package') => {
  return Effect.map(
    snapshotOf({
      '.app.json': content,
    }),
    (snapshot) => {
      return checkApps(snapshot, '.app.json', target);
    },
  );
};

describe('checkApps', () => {
  it.effect('accepts registered server ids of each prefix', () => {
    return Effect.gen(function* () {
      const check = yield* checkContent({
        apps: {
          first: {
            id: 'asdk_app_one',
          },
          second: {
            id: 'connector_two-2',
          },
          third: {
            id: 'templated_apps_three',
            optional: true,
            required: false,
          },
        },
      });

      assert.deepStrictEqual(check.diagnostics, []);
      assert.deepStrictEqual(check.apps, ['asdk_app_one', 'connector_two-2', 'templated_apps_three']);
    });
  });

  it.effect('reads an absent file as one without apps', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({});
      const check = checkApps(snapshot, '.app.json', 'package');

      assert.deepStrictEqual(codesOf(check.diagnostics), ['app_entries_missing']);
    });
  });

  it.effect('refuses a file that is no regular file, UTF-8, JSON or object', () => {
    return Effect.gen(function* () {
      const snapshot = yield* snapshotOf({}, [{ path: '.app.json', type: 'symlink' }]);
      const link = checkApps(snapshot, '.app.json', 'package');
      const binary = yield* checkContent(new Uint8Array([0xff, 0xfe]));
      const malformed = yield* checkContent('{');
      const array = yield* checkContent('[]');

      assert.deepStrictEqual(codesOf(link.diagnostics), ['plugin_apps_path_not_file']);
      assert.deepStrictEqual(codesOf(binary.diagnostics), ['app_manifest_unreadable']);
      assert.deepStrictEqual(codesOf(malformed.diagnostics), ['app_manifest_json_malformed']);
      assert.deepStrictEqual(codesOf(array.diagnostics), ['app_manifest_wrong_type']);
      assert.deepStrictEqual(array.apps, []);
    });
  });

  it.effect('requires an apps object', () => {
    return Effect.gen(function* () {
      const missing = yield* checkContent({});

      const wrong = yield* checkContent({
        apps: [],
      });

      assert.deepStrictEqual(codesOf(missing.diagnostics), ['app_entries_missing']);
      assert.deepStrictEqual(codesOf(wrong.diagnostics), ['app_entries_wrong_type']);
    });
  });

  it.effect('checks each entry', () => {
    return Effect.gen(function* () {
      const check = yield* checkContent({
        apps: {
          badFlags: {
            id: 'connector_x',
            optional: 'yes',
            required: 1,
          },
          badFormat: {
            id: 'other_thing',
          },
          missing: {},
          notObject: 'x',
          wrongType: {
            id: 3,
          },
        },
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['app_entry_optional_wrong_type', 'app_entry_required_wrong_type', 'app_id_format', 'app_id_missing', 'app_entry_wrong_type', 'app_id_wrong_type']);
      assert.deepStrictEqual(check.apps, ['connector_x']);
    });
  });

  it.effect('warns once per id that several entries reference', () => {
    return Effect.gen(function* () {
      const check = yield* checkContent({
        apps: {
          first: {
            id: 'connector_x',
          },
          second: {
            id: 'connector_x',
          },
          third: {
            id: 'connector_x',
          },
        },
      });

      assert.deepStrictEqual(codesOf(check.diagnostics), ['duplicate_app_reference']);
      assert.deepStrictEqual(check.apps, ['connector_x']);
      assert.strictEqual(check.diagnostics[0]?.severity, 'warning');
    });
  });

  it.effect('excludes the bindings from a submission', () => {
    return Effect.gen(function* () {
      const check = yield* checkContent(
        {
          apps: {
            first: {
              id: 'connector_x',
            },
          },
        },
        'submission',
      );

      assert.deepStrictEqual(codesOf(check.diagnostics), ['app_configuration_excluded']);
    });
  });
});
