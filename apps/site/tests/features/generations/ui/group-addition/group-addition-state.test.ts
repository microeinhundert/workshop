import { assert, describe, it } from '@effect/vitest';

import type { AdditionDraft } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';
import { additionDraft, AdditionValidation, countField } from '#src/features/generations/ui/group-addition/group-addition-state.ts';

/**
 * The tag of the count field's validation of an addition holding `entry`, after the steps `then` took.
 */
const tagAfter = (entry: string, then: (form: AdditionDraft['form']) => AdditionDraft['form']) => {
  return AdditionValidation.validate(then(additionDraft(entry, false).form)).fields.count._tag;
};

describe('Group addition state', () => {
  it('shows no verdict on a count that was not left or submitted', () => {
    assert.strictEqual(countField(additionDraft('51', false))._tag, 'NotValidated');
  });

  it('refuses a count above the request limit once the field was left', () => {
    assert.strictEqual(
      tagAfter('51', (form) => {
        return AdditionValidation.blur(form, 'count');
      }),
      'Invalid',
    );
  });

  it('refuses an empty count once a submit was tried', () => {
    assert.strictEqual(tagAfter('', AdditionValidation.submit), 'Invalid');
  });

  it('accepts a count within the request limit once the field was left', () => {
    assert.strictEqual(
      tagAfter('3', (form) => {
        return AdditionValidation.blur(form, 'count');
      }),
      'Valid',
    );
  });
});
