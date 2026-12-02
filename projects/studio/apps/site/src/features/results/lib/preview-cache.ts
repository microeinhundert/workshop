import { Effect, Option, type Result } from 'effect';

import { domain } from '#src/shared/lib/domain-effect.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Where one preview is cached and how it is made. The renderer asks `isMissing` once it holds the codec permit, before it reads the original, so a preview
 * another request stored meanwhile is not rendered again, and then answers none.
 */
export interface PreviewSlot<Asset, Image, Requirements> {
  readonly cached: Operation<Option.Option<Asset>>;
  readonly render: (isMissing: Operation<boolean>) => Operation<Option.Option<Image>>;
  readonly requireStored: (stored: Option.Option<Asset>) => Result.Result<Asset, StudioFailure>;
  readonly store: (image: Image) => Effect.Effect<unknown, StudioFailure, Requirements>;
}

/**
 * Renders and stores the slot's preview unless it is cached by the time the renderer holds the codec permit.
 */
export const renderIfMissing = Effect.fnUntraced(function* <Asset, Image, Requirements>({ cached, render, store }: PreviewSlot<Asset, Image, Requirements>) {
  const rendered = yield* render(Effect.map(cached, Option.isNone));

  if (Option.isSome(rendered)) {
    yield* store(rendered.value);
  }
});

/**
 * Renders the slot's preview if needed and answers it as read back from the cache.
 */
export const renderedPreview = Effect.fnUntraced(function* <Asset, Image, Requirements>(slot: PreviewSlot<Asset, Image, Requirements>) {
  yield* renderIfMissing(slot);
  const stored = yield* slot.cached;

  return yield* domain(() => {
    return slot.requireStored(stored);
  });
});

/**
 * The slot's preview: the cached one, or else one rendered, stored and read back.
 */
export const cachedPreview = Effect.fnUntraced(function* <Asset, Image, Requirements>(slot: PreviewSlot<Asset, Image, Requirements>) {
  const saved = yield* slot.cached;

  if (Option.isSome(saved)) {
    return saved.value;
  }

  return yield* renderedPreview(slot);
});
