import { assert, describe, it } from '@effect/vitest';

import type { FilterRule } from '#src/shared/model/eligibility.ts';
import type { SettingFilter, SettingMode, SettingStatus } from '#src/shared/model/setting.ts';
import { DEFAULT_SNAPSHOT_FILTERS } from '#src/shared/model/snapshot-filters.ts';
import { droppedBy } from '#tests/helpers/judging.ts';
import { snapshotWith } from '#tests/helpers/snapshots.ts';

describe('Snapshot eligibility by setting', () => {
  it.each<{
    readonly mode: SettingMode;
    readonly rule: 'none' | FilterRule;
    readonly setting: SettingFilter;
    readonly status: SettingStatus;
  }>([
    {
      mode: 'lenient',
      rule: 'none',
      setting: 'any',
      status: 'unknown',
    },
    {
      mode: 'strict',
      rule: 'none',
      setting: 'any',
      status: 'unknown',
    },
    {
      mode: 'lenient',
      rule: 'none',
      setting: 'outdoor',
      status: 'outdoor',
    },
    {
      mode: 'strict',
      rule: 'none',
      setting: 'outdoor',
      status: 'outdoor',
    },
    {
      mode: 'lenient',
      rule: 'setting',
      setting: 'outdoor',
      status: 'indoor',
    },
    {
      mode: 'strict',
      rule: 'setting',
      setting: 'outdoor',
      status: 'indoor',
    },
    {
      mode: 'lenient',
      rule: 'none',
      setting: 'outdoor',
      status: 'unknown',
    },
    {
      mode: 'strict',
      rule: 'setting',
      setting: 'outdoor',
      status: 'unknown',
    },
    {
      mode: 'lenient',
      rule: 'none',
      setting: 'indoor',
      status: 'indoor',
    },
    {
      mode: 'lenient',
      rule: 'setting',
      setting: 'indoor',
      status: 'outdoor',
    },
    {
      mode: 'lenient',
      rule: 'none',
      setting: 'indoor',
      status: 'unknown',
    },
    {
      mode: 'strict',
      rule: 'setting',
      setting: 'indoor',
      status: 'unknown',
    },
  ])('judges $status under $setting in $mode mode: $rule', ({ mode, rule, setting, status }) => {
    const snapshot = snapshotWith(1, {
      setting: {
        reasons: [],
        status,
      },
    });

    const dropped = droppedBy(snapshot, {
      ...DEFAULT_SNAPSHOT_FILTERS,
      setting,
      settingMode: mode,
    });

    assert.strictEqual(dropped, rule);
  });
});
