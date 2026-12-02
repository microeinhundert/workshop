import { Array, Context, Effect, Function, Layer, Option, Result } from 'effect';
import { Base64 } from 'effect/encoding';

import { type ReadyResult, StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { PreviewService } from '#src/features/results/lib/preview-service.ts';
import { type CardPreviewPlan, cardPreviewPlan, MAX_CARD_PREVIEW_TOTAL_BYTES } from '#src/features/results/model/result-card-budget.ts';
import type { ResultCardFacts } from '#src/features/results/model/result-card.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import { withReleasedAsset } from '#src/shared/lib/released-asset-body.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * The facts read so far, in order, and the preview bytes they carry.
 */
interface CardRun {
  readonly facts: readonly ResultCardFacts[];
  readonly previewBytes: number;
}

/**
 * A preview of a card as read: the picture and the encoded bytes it takes of the result's budget.
 */
interface CardPreview {
  readonly bytes: number;
  readonly picture: NonNullable<ResultCardFacts['preview']>;
}

/**
 * The preview of a stored asset as the card carries it, none when the asset is larger than `maxBytes`.
 */
const cardPreview = Effect.fnUntraced(function* (asset: StoredAsset, maxBytes: number) {
  if (asset.size > maxBytes) {
    return Option.none<CardPreview>();
  }

  const data = yield* asset.readBytes;

  return Option.some<CardPreview>({
    bytes: data.length,
    picture: {
      data: Base64.encode(data),
      mime: asset.mime,
    },
  });
});

/**
 * Logs that a card preview could not be read, by the kind of its failure; the image shows without a picture.
 */
const logUnavailablePreview = (error: StudioFailure) => {
  return Effect.logWarning('result_card_preview_unavailable').pipe(
    Effect.annotateLogs({
      failure: error._tag,
    }),
    Effect.as(Option.none<CardPreview>()),
  );
};

/**
 * Logs that a generation could not be read for the card, by the kind of its failure; the card goes on without it.
 */
const logUnavailableGeneration = (error: StudioFailure) => {
  return Effect.logWarning('result_card_generation_unavailable').pipe(
    Effect.annotateLogs({
      failure: error._tag,
    }),
  );
};

/**
 * The facts of a card from a generation's stored result, with its preview if it has one.
 */
const factsOf = (ref: GenerationRef, ready: ReadyResult, loaded: Option.Option<CardPreview>): ResultCardFacts => {
  const facts: ResultCardFacts = {
    created: ready.generation.created,
    mime: ready.asset.mime,
    requestId: ref.requestId,
    size: ready.asset.size,
  };

  return Option.match(loaded, {
    onNone: Function.constant(facts),
    onSome: ({ picture }) => {
      return {
        ...facts,
        preview: picture,
      };
    },
  });
};

/**
 * The run with one more generation's facts, which took the preview's bytes, if it has one, of the result's budget.
 */
const extended = (run: CardRun, facts: ResultCardFacts, loaded: Option.Option<CardPreview>): CardRun => {
  return {
    facts: Array.append(run.facts, facts),
    previewBytes:
      run.previewBytes +
      Option.match(loaded, {
        onNone: Function.constant(0),
        onSome: ({ bytes }) => {
          return bytes;
        },
      }),
  };
};

/**
 * The services the card reads generations through.
 */
interface CardDependencies {
  readonly preview: (typeof PreviewService)['Service'];
  readonly storedResult: (typeof StoredResult)['Service'];
}

/**
 * A tile preview to read: the stored result already read, the card's preview plan and the room left of the result's
 * preview budget.
 */
interface PreviewRequest {
  readonly plan: CardPreviewPlan;
  readonly ready: ReadyResult;
  readonly room: number;
}

/**
 * The tile preview of a ready generation at one width, none when it is larger than the plan's cap; a preview that
 * cannot be read is none.
 */
const previewAt = ({ preview }: CardDependencies, { plan, ready }: PreviewRequest, width: number) => {
  return withReleasedAsset(
    preview.imageOfReady(ready, {
      version: PREVIEW_VERSION,
      view: 'tile',
      width,
    }),
    (asset) => {
      return cardPreview(asset, plan.maxBytes);
    },
  ).pipe(Effect.catch(logUnavailablePreview));
};

/**
 * The tile preview of the largest of the plan's widths that fits, tried largest first; a smaller width is read only
 * while no larger one fit, and none when none fits.
 */
const firstFitting = (dependencies: CardDependencies, request: PreviewRequest) => {
  return Effect.findFirstFilter(request.plan.widths, (width) => {
    return previewAt(dependencies, request, width).pipe(Effect.map(Result.fromOption(Function.constVoid)));
  });
};

/**
 * The tile preview of a ready generation when it fits in the room left of the result's budget, at the largest of the
 * plan's widths that fits its cap; none is rendered once the room left is below the plan's cap, since a preview
 * rendered past the budget reaches no one.
 */
const previewWithin = (dependencies: CardDependencies, request: PreviewRequest) => {
  if (request.room < request.plan.maxBytes) {
    return Effect.succeedNone;
  }

  return firstFitting(dependencies, request);
};

/**
 * Adds one generation to a run: its facts and, if the budget has room for it, its preview. A generation that cannot be
 * read leaves the run as it was.
 */
const withGeneration = (dependencies: CardDependencies, plan: CardPreviewPlan) => {
  return Effect.fnUntraced(
    function* (run: CardRun, ref: GenerationRef) {
      const ready = yield* dependencies.storedResult.ready(ref);

      const loaded = yield* previewWithin(dependencies, {
        plan,
        ready,
        room: MAX_CARD_PREVIEW_TOTAL_BYTES - run.previewBytes,
      });

      return extended(run, factsOf(ref, ready, loaded), loaded);
    },
    (effect, run) => {
      return Effect.catch(effect, (error) => {
        return Effect.as(logUnavailableGeneration(error), run);
      });
    },
  );
};

/**
 * Reads the facts and previews of finished generations, one after another, until the tool result's preview budget
 * (`MAX_CARD_PREVIEW_TOTAL_BYTES`) is spent.
 */
const factsOperation = (dependencies: CardDependencies) => {
  return Effect.fn('ResultCards.facts')(function* (refs: readonly GenerationRef[]) {
    const run = yield* Effect.reduce(
      refs,
      (): CardRun => {
        return {
          facts: [],
          previewBytes: 0,
        };
      },
      withGeneration(dependencies, cardPreviewPlan(refs.length)),
    );

    return run.facts;
  });
};

/**
 * Builds the card use cases on the stored results and the tile previews.
 */
const make = Effect.gen(function* () {
  const storedResult = yield* StoredResult;
  const preview = yield* PreviewService;

  return {
    facts: factsOperation({
      preview,
      storedResult,
    }),
  };
});

/**
 * Reads what the result card of a tool shows of finished generations: their facts and size-capped preview pictures.
 */
export class ResultCardService extends Context.Service<ResultCardService>()('@microeinhundert/studio-site/features/results/lib/result-card-service/ResultCardService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
