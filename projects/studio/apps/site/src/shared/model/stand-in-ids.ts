import { type DraftId, DraftIdSchema, type RequestId, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The ids of a stand-in, the record a view draws while its query has no result: they name no saved draft or
 * request, so nothing the stand-in draws links to or loads a real one.
 */
export interface StandInIds {
  readonly draftId: DraftId;
  readonly requestId: RequestId;
}

/**
 * The name every stand-in id carries.
 */
const STAND_IN = 'stand-in';

/**
 * The ids of a view's one stand-in, such as the image a result page draws while it loads.
 */
export const STAND_IN_IDS: StandInIds = {
  draftId: DraftIdSchema.make(STAND_IN),
  requestId: RequestIdSchema.make(STAND_IN),
};

/**
 * The ids of the stand-in at `index` of a list of them, such as a listing's stand-in page: each request id is its
 * own, so the list keys them apart.
 */
export const standInIdsAt = (index: number): StandInIds => {
  return {
    draftId: STAND_IN_IDS.draftId,
    requestId: RequestIdSchema.make(`${STAND_IN}-${index}`),
  };
};
