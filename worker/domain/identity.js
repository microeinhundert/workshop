export function identifier(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) {
    throw Error('Invalid identifier');
  }
  return value;
}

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
