import { Schema } from 'effect';

import { StageApi } from '#src/shared/model/stage-api.ts';

/**
 * `FPerihelionApi`, what `GetApi` answers.
 */
export const WireStageApi = StageApi.pipe(
  Schema.encodeKeys({
    version: 'Version',
    webSocketMessages: 'WebSocketMessages',
  }),
);
