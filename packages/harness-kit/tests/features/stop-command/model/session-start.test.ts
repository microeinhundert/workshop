import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option } from 'effect';

import { sessionStartTime } from '#src/features/stop-command/model/session-start.ts';

describe('sessionStartTime', () => {
  it('is the first timestamp of the transcript', () => {
    const transcript = Array.join(['{"type":"summary"}', '{"type":"user","timestamp":"2026-03-02T09:15:00.000Z"}', '{"type":"assistant","timestamp":"2026-03-02T09:16:00.000Z"}'], '\n');

    assert.deepStrictEqual(sessionStartTime(transcript), Option.some('2026-03-02T09:15:00.000Z'));
  });

  it('an unparseable first date gives none, so the base falls back', () => {
    const transcript = Array.join(['{"type":"user","timestamp":"yesterday"}', '{"type":"assistant","timestamp":"2026-03-02T09:16:00.000Z"}'], '\n');

    assert.deepStrictEqual(sessionStartTime(transcript), Option.none());
  });

  it('a transcript with no timestamp in its first 50 lines gives none', () => {
    const lines = Array.makeBy(50, Function.constant('{"type":"summary"}'));

    const transcript = Array.join([...lines, '{"type":"user","timestamp":"2026-03-02T09:15:00.000Z"}', 'not json'], '\n');

    assert.deepStrictEqual(sessionStartTime(transcript), Option.none());
  });
});
