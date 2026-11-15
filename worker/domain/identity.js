import { requireIdentifier } from './guards.js';

export const identifier = requireIdentifier;

/** Identifies one generation without passing draft/request ID pairs everywhere. */
export class GenerationRef {
  constructor(draftId, requestId) {
    this.draftId = identifier(draftId);
    this.requestId = identifier(requestId);
    Object.freeze(this);
  }

  toJSON() {
    return { draft_id: this.draftId, request_id: this.requestId };
  }
}
