import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';

import { Placeholder } from '#src/primitives/placeholder/placeholder.ts';

/**
 * A title, as a component's model holds it.
 */
const Title = Schema.NonEmptyString;

describe('Placeholder values', () => {
  it('stands in for a value that is still loading, with a value of its schema', () => {
    const shown = Placeholder.make(Title, 'A title of typical length');

    assert.isTrue(Placeholder.isPlaceholder(shown));
    assert.strictEqual(shown.value, 'A title of typical length');
  });

  it('holds a value once it has loaded', () => {
    const shown = Placeholder.loaded('Summer');

    assert.isFalse(Placeholder.isPlaceholder(shown));
    assert.strictEqual(shown.value, 'Summer');
  });

  it('is a model field whose schema takes both a stand-in and a loaded value', () => {
    const isShownTitle = Schema.is(Placeholder.shown(Title));

    assert.isTrue(isShownTitle(Placeholder.make(Title, 'A title of typical length')));
    assert.isTrue(isShownTitle(Placeholder.loaded('Summer')));
    assert.isFalse(isShownTitle(Placeholder.loaded('')));
  });
});
