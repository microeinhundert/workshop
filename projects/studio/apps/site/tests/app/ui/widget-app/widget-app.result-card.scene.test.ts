// @vitest-environment happy-dom

import { Component } from '@effect/ui';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { OpenLink, TrackGeneration } from '#src/app/ui/widget-app/widget-app.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * A one-pixel PNG, as the base64 preview the tool result carries.
 */
const PREVIEW_DATA = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/**
 * The tool result of a tool whose `_meta` carries a result card of the given images.
 */
const toolResultOf = (images: readonly Schema.Json[]) => {
  return {
    _meta: {
      'studio/resultCard': {
        images,
      },
    },
    structuredContent: {
      status: 'Ready',
    },
  };
};

/**
 * A finished image of a card, with its preview, facts and the absolute URLs of its original and its page.
 */
const finishedImage = (requestId: string) => {
  return {
    created: '2026-11-30T10:15:00.000Z',
    detailsUrl: `${STUDIO_ORIGIN}/results/draft-1/${requestId}`,
    downloadUrl: `${STUDIO_ORIGIN}/download/draft-1/${requestId}`,
    draftId: 'draft-1',
    mime: 'image/png',
    preview: {
      data: PREVIEW_DATA,
      mime: 'image/png',
    },
    requestId,
    size: 2_411_724,
    status: 'Ready',
  };
};

/**
 * An image of a card that is still generating.
 */
const pendingImage = (requestId: string) => {
  return {
    draftId: 'draft-1',
    requestId,
    status: 'Pending',
  };
};

/**
 * The command that asks the host to open the URL.
 */
const opening = (url: string) => {
  return OpenLink.make({
    origin: STUDIO_ORIGIN,
    url,
  });
};

/**
 * The buttons of the card.
 */
const BUTTONS = Locator.tag('button');

/**
 * The pictures a person is shown, by their accessible names; each picture's blurred copy is hidden.
 */
const PICTURES = HtmlLocator.role('img');

describe('Widget result card scenes', () => {
  it.effect('shows a single result with its header, picture, summary and its buttons', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(toolResultOf([finishedImage('request-1')]));

      scene
        .expect(Locator.attr('src', `data:image/png;base64,${PREVIEW_DATA}`))
        .toExist()
        .expect(Locator.text('2.3\u00A0MiB · Nov\u00A030,\u00A02026'))
        .toExist()
        .expect(Locator.tag('header'))
        .toHaveText('Result · FLUX 3.1 Image')
        .expect(BUTTONS)
        .toHaveCount(3);
    });
  });

  it.effect('shows a group as a grid of its images, each with its own buttons', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(toolResultOf([finishedImage('request-1'), finishedImage('request-2'), pendingImage('request-3')]));

      scene.expect(Locator.text('Group · 3 images · FLUX 3.1 Image')).toExist().expect(Locator.tag('article')).toHaveCount(3).expect(PICTURES).toHaveCount(2).expect(BUTTONS).toHaveCount(6);
    });
  });

  it.effect('shows a single result without a preview as its note above labelled Download and Details buttons', () => {
    return Effect.gen(function* () {
      const { preview: _preview, ...withoutPreview } = finishedImage('request-1');
      const scene = yield* widgetSceneShowing(toolResultOf([withoutPreview]));

      scene.expect(Locator.text('Preview not included')).toExist().expect(Locator.text('Download')).toExist().expect(Locator.text('Details')).toExist().expect(PICTURES).toBeAbsent();
    });
  });

  it.effect('shows a pending poll as a status without buttons', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(toolResultOf([pendingImage('request-1')]));

      scene
        .resolve(
          TrackGeneration.make({
            draftId: DraftIdSchema.make('draft-1'),
            requestId: RequestIdSchema.make('request-1'),
          }),
          WidgetAppMessage.FailedTrackGeneration(),
        )
        .expect(Locator.text('Pending…'))
        .toExist()
        .expect(BUTTONS)
        .toBeAbsent();
    });
  });

  it.effect('asks the host to open the download URL of the original when Download is pressed', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(toolResultOf([finishedImage('request-1')]));

      scene.click(Locator.text('Download')).resolve(opening(`${STUDIO_ORIGIN}/download/draft-1/request-1`), Component.noop);
    });
  });

  it.effect('asks the host to open the result page when the preview of an image is pressed', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(toolResultOf([finishedImage('request-1'), finishedImage('request-2')]));

      scene.click(Locator.attr('aria-label', 'Open Generated image 2 of 2')).resolve(opening(`${STUDIO_ORIGIN}/results/draft-1/request-2`), Component.noop);
    });
  });

  it.effect('asks the host to open the result page when Details is pressed', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(toolResultOf([finishedImage('request-1'), finishedImage('request-2')]));

      scene.click(Locator.attr('aria-label', 'Details image 2')).resolve(opening(`${STUDIO_ORIGIN}/results/draft-1/request-2`), Component.noop);
    });
  });
});
