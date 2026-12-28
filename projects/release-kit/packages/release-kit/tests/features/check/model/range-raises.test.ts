import { assert, describe, it } from '@effect/vitest';

import { isRaisedRange } from '#src/features/check/model/range-raises.ts';

/**
 * A row of the tables: what a manifest names a dependency by, before and after.
 */
interface RangeRow {
  readonly after: string;
  readonly before: string;
}

describe('Range raises', () => {
  it.each<RangeRow>([
    { after: '4.2.2', before: '4.2.1' },
    { after: '17.0.6', before: '16.20.4' },
    { after: '1.10.0', before: '1.9.0' },
    { after: '^4.2.2', before: '^4.2.1' },
    { after: '~4.3', before: '~4.2' },
    { after: '5.x', before: '4.x' },
    { after: '>=1.4.0 <3.0.0', before: '>=1.2.0 <2.0.0' },
    { after: '1.2.0 - 3.0.0', before: '1.2.0 - 2.3.4' },
    { after: '^18.3.0 || ^19.1.0', before: '^18.3.0 || ^19.0.0' },
    { after: '5.0.0-beta.2', before: '5.0.0-beta.1' },
    { after: '5.0.0', before: '5.0.0-beta.2' },
    { after: 'npm:@acme/bolts-core@8.5.0', before: 'npm:@acme/bolts-core@8.4.0' },
    { after: 'npm:bolts@^8.5.0', before: 'npm:bolts@^8.4.0' },
  ])('takes $before to $after as raised', ({ after, before }) => {
    assert.isTrue(isRaisedRange(before, after));
  });

  it.each<RangeRow>([
    { after: '4.2.1', before: '4.2.1' },
    { after: '4.2.1', before: '4.2.2' },
    { after: '^4.2.1', before: '^4.2.2' },
    { after: '5.0.0-beta.1', before: '5.0.0' },
    { after: '5.0.0-beta.1', before: '4.2.1' },
    { after: '^5.0.0-beta.1', before: '^4.2.1' },
    { after: '>=1.1.0 <3.0.0', before: '>=1.2.0 <2.0.0' },
    { after: '^18.2.0 || ^19.1.0', before: '^18.3.0 || ^19.0.0' },
  ])('takes $before to $after, the same, lower somewhere or a prerelease from now on, as not raised', ({ after, before }) => {
    assert.isFalse(isRaisedRange(before, after));
  });

  it.each<RangeRow>([
    { after: '^4.2.2', before: '4.2.1' },
    { after: '4.2.2', before: '^4.2.1' },
    { after: '5.1.0', before: '5.x' },
    { after: '^5.1.0', before: '^5.0' },
    { after: '^18.0.0 || ^19.0.0', before: '^18.0.0' },
    { after: '^5.0.0', before: '*' },
    { after: '*', before: '^5.0.0' },
  ])('takes $before to $after, written in another form, as not raised', ({ after, before }) => {
    assert.isFalse(isRaisedRange(before, after));
  });

  it.each<RangeRow>([
    { after: 'beta', before: 'latest' },
    { after: 'v2', before: 'v1' },
    { after: 'https://acme.example/bolts-1.1.0.tgz', before: 'https://acme.example/bolts-1.0.0.tgz' },
    { after: 'git+https://github.com/acme/bolts.git#v1.1.0', before: 'git+https://github.com/acme/bolts.git#v1.0.0' },
    { after: 'acme/bolts#semver:^1.1.0', before: 'acme/bolts#semver:^1.0.0' },
    { after: 'file:../bolts-1.1.0', before: 'file:../bolts-1.0.0' },
    { after: 'workspace:^1.1.0', before: 'workspace:^1.0.0' },
    { after: '1.1.0', before: 'file:../bolts' },
    { after: 'npm:@acme/nuts@8.5.0', before: 'npm:@acme/bolts@8.4.0' },
    { after: 'npm:@acme/bolts@8.5.0', before: '8.4.0' },
    { after: '8.5.0', before: 'npm:@acme/bolts@8.4.0' },
    { after: 'npm:@acme/bolts@beta', before: 'npm:@acme/bolts@8.4.0' },
    { after: 'npm:bolts@file:../bolts-1.1.0', before: 'npm:bolts@file:../bolts-1.0.0' },
  ])('takes $before to $after, which may install something else, as not raised', ({ after, before }) => {
    assert.isFalse(isRaisedRange(before, after));
  });
});
