import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { activeNote, failureNote } from '#src/features/results/model/failure-note.ts';

describe('Failure note', () => {
  it('names the categories a moderation refusal flagged and what to change', () => {
    const note = failureNote('Content Moderated', Option.some('BFL moderation flagged: violence, nudity'));

    assert.strictEqual(note, 'The image service’s moderation flagged: violence, nudity. Change the prompt or the reference images, then try again.');
  });

  it('asks to change the request when a moderation refusal names no category', () => {
    assert.strictEqual(failureNote('Request Moderated', Option.none()), 'The image service’s moderation refused this request. Change the prompt or the reference images, then try again.');
  });

  it('says the stored reason of any other failure as it was stored', () => {
    const credits = 'BFL refused the request (HTTP 402): the BFL account has too few credits; add credits at BFL.';

    assert.strictEqual(failureNote('Rejected', Option.some(credits)), credits);
  });

  it('says what a failure without a stored reason means', () => {
    assert.strictEqual(failureNote('Error', Option.none()), 'The image service reported an error and sent no picture.');
    assert.strictEqual(failureNote('Task not found', Option.none()), 'The image service no longer knows this request.');
    assert.strictEqual(failureNote('Unknown', Option.none()), 'Studio never learned how this request ended.');
  });

  it('reads the active phases in user words', () => {
    assert.strictEqual(activeNote('Pending'), 'Queued…');
    assert.strictEqual(activeNote('Submitting'), 'Queued…');
    assert.strictEqual(activeNote('Reasoning'), 'Rendering…');
    assert.strictEqual(activeNote('Generating'), 'Rendering…');
  });
});
