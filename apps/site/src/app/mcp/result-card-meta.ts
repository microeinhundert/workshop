import { Array, Effect, Function, Option, Struct } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { encodeWith } from '#src/app/mcp/content-tool.ts';
import type { StudioLinks } from '#src/app/views/studio-links.ts';
import { viewerLinks } from '#src/app/views/viewer.ts';
import { type GenerationStatusSchema, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import { type ResultCardFacts, ResultCardMetaSchema } from '#src/features/results/model/result-card.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * A generation a result card shows: its address and its status.
 */
export interface CardSubject extends GenerationRef {
  readonly status: typeof GenerationStatusSchema.Type;
}

/**
 * Encodes the `_meta` of a tool result the result card shows.
 */
const encodeCardMeta = encodeWith(ResultCardMetaSchema);

/**
 * The absolute URLs of a finished generation: the download of its original and its result page, on the viewer's
 * origin; none while it is not finished.
 */
const linksOf = (subject: CardSubject, links: StudioLinks) => {
  if (!isGenerationReady(subject.status)) {
    return {};
  }

  return {
    detailsUrl: links.result(subject),
    downloadUrl: links.download(subject),
  };
};

/**
 * The image of a subject: its status and links, and the facts read of it when it is finished.
 */
const imageOf = (subject: CardSubject, facts: readonly ResultCardFacts[], links: StudioLinks) => {
  const found = Array.findFirst(facts, ({ requestId }) => {
    return requestId === subject.requestId;
  });

  return {
    ...Option.getOrElse(found, Function.constant({})),
    ...linksOf(subject, links),
    requestId: subject.requestId,
    status: subject.status,
  };
};

/**
 * The `_meta` of a tool result whose generations the result card shows: each one's status and, for the finished ones, the
 * facts and size-capped preview the Studio reads and the links of its original and its page, on the viewer's origin.
 */
export const resultCardMeta = Effect.fnUntraced(function* (subjects: readonly CardSubject[]) {
  const studio = yield* StudioService;
  const links = yield* viewerLinks;

  const finished = Array.filter(subjects, ({ status }) => {
    return isGenerationReady(status);
  });

  const facts = yield* studio.resultCardFacts(
    Array.map(finished, (subject) => {
      return Struct.pick(subject, GENERATION_REF_KEYS);
    }),
  );

  return yield* encodeCardMeta({
    'studio/resultCard': {
      images: Array.map(subjects, (subject) => {
        return imageOf(subject, facts, links);
      }),
    },
  });
});
