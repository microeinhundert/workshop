import { Schema, Struct } from 'effect';

import { isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { GENERATION_REF_KEYS } from '#src/shared/model/identifiers.ts';

/**
 * What a group's listing keeps of a member: everything of its generation but the input and submitted prompt it was
 * submitted with. A listed member says how it stands; it has no transitions and no way to be saved, since a save of it
 * would drop both.
 */
export class ListedMember extends Schema.Class<
  ListedMember,
  {
    readonly brand: unique symbol;
  }
>('ListedMember')(Struct.omit(Generation.fields, ['input', 'submittedPrompt'])) {
  /**
   * Whether the member was deleted and only a tombstone remains.
   */
  get isDeleted() {
    return this.status === 'Deleted';
  }

  /**
   * Whether BFL finished the member's image and its result was stored.
   */
  get isReady() {
    return isGenerationReady(this.status);
  }

  /**
   * The draft and request identity of this member.
   */
  get ref() {
    return Struct.pick(this, GENERATION_REF_KEYS);
  }

  /**
   * The member a generation lists as, without its input and submitted prompt.
   */
  static of(generation: Generation) {
    return ListedMember.make(Struct.omit(generation, ['input', 'submittedPrompt']));
  }
}
