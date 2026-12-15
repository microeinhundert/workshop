import { Command, Component, Subscription } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Function, Option, Schema, Stream } from 'effect';

import { WidgetAppCardSending } from '#src/app/ui/widget-app/widget-app-card.ts';
import { chooseMode, openSiteLink, shareThumbnails, uploadingPhoto, watchingSave } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { ThumbnailShareSchema, WidgetAppMessage, WidgetAppModel, WidgetAppProps, type WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { cardAfterSave, cardOf, cardThumbnailShare, saveTarget, trackedGenerationOf } from '#src/app/ui/widget-app/widget-app-state.ts';
import { trackGeneration } from '#src/app/ui/widget-generation-tracking.ts';
import { GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { CardSaveSchema, slowedSave, UploadStatusSchema, withPhotoPreview } from '#src/features/drafts/model/upload-status.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { DraftIdSchema, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

import styles from '#src/app/ui/widget-app/widget-app.module.css';

/**
 * The name of the Subscription through which the widget hears the host's tool results.
 */
export const TOOL_RESULTS_SUBSCRIPTION = 'ToolResults';

/**
 * The tool results the MCP Apps host sends, as the widget's messages, for as long as the widget runs: the bridge opens
 * the conversation with the host when the stream starts, which a Subscription does in the browser only.
 */
const TOOL_RESULTS = Subscription.make(
  TOOL_RESULTS_SUBSCRIPTION,
  Stream.unwrap(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return mcpAppsBridge.toolResults;
    }),
  ).pipe(
    Stream.map((result) => {
      return WidgetAppMessage.ReceivedToolResult({
        result,
      });
    }),
  ),
);

/**
 * Asks the MCP Apps host to open a URL in the user's browser, through `openSiteLink`, which refuses any URL off the
 * origin the widget was served with. The widget takes no action on the host's answer, so the command is silent.
 */
export class OpenLink extends Command.Service<OpenLink>()('@microeinhundert/studio-site/app/ui/widget-app/widget-app/OpenLink', {
  args: {
    origin: Schema.String,
    url: Schema.String,
  },
}) {
  /**
   * The command answered by the MCP Apps bridge.
   */
  static readonly layer = this.toLayer(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return ({ origin, url }) => {
        return openSiteLink(mcpAppsBridge, origin, url);
      };
    }),
  );
}

/**
 * Saves the generation mode the user chose on the draft card and starts the composition, through `chooseMode`; it
 * answers the saved draft's tool result or the reason the mode was not saved.
 */
export class ChooseMode extends Command.Service<ChooseMode>()('@microeinhundert/studio-site/app/ui/widget-app/widget-app/ChooseMode', {
  args: {
    draftId: DraftIdSchema,
    mode: GenerationModeAnswerSchema,
  },
  success: WidgetAppMessage,
}) {
  /**
   * The command answered by the MCP Apps bridge.
   */
  static readonly layer = this.toLayer(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return (choice) => {
        return chooseMode(mcpAppsBridge, choice);
      };
    }),
  );
}

/**
 * Shows the model the thumbnails of the draft the card shows, through `shareThumbnails`, which uploads nothing the
 * widget state records as shown already. The widget takes no action on the answer, so the command is silent. A save
 * of a photo or a mode ends it before its next call of the host, and no card shares while a save is under way: the save
 * shares the saved draft's thumbnails itself, before it tells the model, and once it ends the widget shares those of
 * the card it keeps, so the widget state records the card the widget shows.
 */
export class ShareThumbnails extends Command.Service<ShareThumbnails>()('@microeinhundert/studio-site/app/ui/widget-app/widget-app/ShareThumbnails', {
  args: ThumbnailShareSchema.fields,
  mode: 'queue',
}) {
  /**
   * The command answered by the MCP Apps bridge.
   */
  static readonly layer = this.toLayer(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return (share) => {
        return shareThumbnails(mcpAppsBridge, share);
      };
    }),
  );
}

/**
 * Polls the generation the result card tracks, through `trackGeneration`; it answers the tool result of where the
 * generation stands, or that the poll could not be made. A widget tracks one generation: a new run replaces the poll
 * in flight.
 */
export class TrackGeneration extends Command.Service<TrackGeneration>()('@microeinhundert/studio-site/app/ui/widget-app/widget-app/TrackGeneration', {
  args: GenerationRefSchema.fields,
  mode: 'switch',
  success: WidgetAppMessage,
}) {
  /**
   * The command answered by the MCP Apps bridge.
   */
  static readonly layer = this.toLayer(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return (generation) => {
        return trackGeneration(mcpAppsBridge, generation);
      };
    }),
  );
}

/**
 * Uploads the photo the user chose in the draft card and has the Studio save it in the card's slot, through
 * `uploadingPhoto`, a stream Command: it answers the photo's preview once read from the file, which the card shows
 * while the photo uploads, and the saved draft's tool result or the reason the photo was not saved.
 */
export class UploadPhoto extends Command.Service<UploadPhoto>()('@microeinhundert/studio-site/app/ui/widget-app/widget-app/UploadPhoto', {
  args: {
    draftId: DraftIdSchema,
    file: Schema.instanceOf(File),
    slot: UploadSlotSchema,
  },
  stream: true,
  success: WidgetAppMessage,
}) {
  /**
   * The command answered by the MCP Apps bridge and the browser's reading of the file.
   */
  static readonly layer = this.toLayer(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return (upload) => {
        return uploadingPhoto(mcpAppsBridge, upload);
      };
    }),
  );
}

/**
 * Tells the widget once a save of a photo or a mode has run longer than the card waits quietly (`watchingSave`), so the
 * card says it is still saving. A save that ends interrupts it, and a new save replaces it.
 */
export class WatchSave extends Command.Service<WatchSave>()('@microeinhundert/studio-site/app/ui/widget-app/widget-app/WatchSave', {
  args: {},
  mode: 'switch',
  success: WidgetAppMessage,
}) {
  /**
   * The command, which waits and needs nothing.
   */
  static readonly layer = this.toLayer(Function.constant(watchingSave));
}

/**
 * The command that shows the model the thumbnails of a draft card, none for a card without any.
 */
const sharing = (card: typeof WidgetCard.Type) => {
  return Option.toArray(
    Option.map(cardThumbnailShare(card), (share) => {
      return ShareThumbnails.make(share);
    }),
  );
};

/**
 * The command that shares the thumbnails of the card the widget shows, none while it shows none: what a save that
 * failed runs, since it ended the card's share and shared nothing itself.
 */
const sharingShown = (model: typeof WidgetAppModel.Type) => {
  return Array.flatMap(Option.toArray(model.card), sharing);
};

/**
 * The command that polls the generation the card of a tool result tracks; for a result without a card, or whose card
 * tracks none, the one that ends a poll in flight, so it cannot replace the card with an earlier one.
 */
const tracking = (card: Option.Option<typeof WidgetCard.Type>) => {
  return Option.match(Option.flatMap(card, trackedGenerationOf), {
    onNone: () => {
      return Command.interrupt(TrackGeneration);
    },
    onSome: (generation) => {
      return TrackGeneration.make(generation);
    },
  });
};

/**
 * The widget a ChatGPT conversation shows for a Studio tool result, mounted client-only in the host's sandboxed frame:
 * it hears the tool result over the MCP Apps bridge and draws it as a card (`WidgetAppCardSending`). Every change goes
 * through the conversation but two of the draft card: its upload control, whose photo the widget uploads to the host
 * and has the Studio save, and its mode buttons, whose mode the widget has the Studio save before it asks for the image
 * in the conversation; while it uploads a photo, the card shows the photo read from the chosen file (`UploadPhoto`).
 * It also asks the host to open links, shows the model the thumbnails of a draft card
 * (`ShareThumbnails`) and polls the generation of a result card until it is finished or ended (`TrackGeneration`).
 */
export const WidgetApp = Html.component({
  message: WidgetAppMessage,
  model: WidgetAppModel,
  name: 'WidgetApp',
  props: WidgetAppProps,
})
  .make({
    init: Function.constant({
      card: Option.none(),
      resultDuringSave: false,
      upload: UploadStatusSchema.cases.Idle.make({}),
    }),
    subscriptions: () => {
      return [TOOL_RESULTS];
    },
    update: {
      ChoseMode: ($, { mode }) => {
        const target = saveTarget($.model);

        if (Option.isNone(target)) {
          return $.model;
        }

        return $.evolve({
          resultDuringSave: false,
          upload: UploadStatusSchema.cases.Saving.make({
            isSlow: false,
            what: CardSaveSchema.cases.Mode.make({
              mode,
            }),
          }),
        }).run(
          Command.interrupt(ShareThumbnails),
          WatchSave.make({}),
          ChooseMode.make({
            draftId: target.value,
            mode,
          }),
        );
      },
      ChoseUploadFiles: ($, { files, slot }) => {
        const upload = Option.zipWith(Array.head(files), saveTarget($.model), (file, draftId) => {
          return {
            draftId,
            file,
            slot,
          };
        });

        if (Option.isNone(upload)) {
          return $.model;
        }

        return $.evolve({
          resultDuringSave: false,
          upload: UploadStatusSchema.cases.Saving.make({
            isSlow: false,
            what: CardSaveSchema.cases.Photo.make({
              preview: Option.none(),
              slot,
            }),
          }),
        }).run(Command.interrupt(ShareThumbnails), WatchSave.make({}), UploadPhoto.make(upload.value));
      },
      FailedChooseMode: ($, { message }) => {
        return $.evolve({
          resultDuringSave: false,
          upload: UploadStatusSchema.cases.Failed.make({
            message,
          }),
        }).run(Command.interrupt(WatchSave), ...sharingShown($.model));
      },
      FailedTrackGeneration: ($) => {
        return $.model;
      },
      FailedUploadPhoto: ($, { message }) => {
        return $.evolve({
          resultDuringSave: false,
          upload: UploadStatusSchema.cases.Failed.make({
            message,
          }),
        }).run(Command.interrupt(WatchSave), ...sharingShown($.model));
      },
      LoadedPhotoPreview: ($, { preview }) => {
        return $.evolve({
          upload: withPhotoPreview($.model.upload, preview),
        });
      },
      ReceivedToolResult: ($, { result }) => {
        const card = cardOf($.props.origin, result);

        if (UploadStatusSchema.guards.Saving($.model.upload)) {
          return $.evolve({
            card,
            resultDuringSave: true,
          }).run(tracking(card));
        }

        return $.evolve({
          card,
        }).run(...Array.flatMap(Option.toArray(card), sharing), tracking(card));
      },
      RequestedOpenLink: ($, { url }) => {
        return $.run(
          OpenLink.make({
            origin: $.props.origin,
            url,
          }),
        );
      },
      SlowedSave: ($) => {
        return $.evolve({
          upload: slowedSave,
        });
      },
      SucceededChooseMode: ($, { result }) => {
        const card = cardAfterSave($.model, result);

        return $.evolve({
          card,
          resultDuringSave: false,
          upload: UploadStatusSchema.cases.Idle.make({}),
        }).run(Command.interrupt(WatchSave), ...Array.flatMap(Option.toArray(card), sharing));
      },
      SucceededTrackGeneration: ($, { result }) => {
        const card = cardOf($.props.origin, result);

        return $.evolve({
          card,
        }).run(tracking(card));
      },
      SucceededUploadPhoto: ($, { result }) => {
        const card = cardAfterSave($.model, result);

        return $.evolve({
          card,
          resultDuringSave: false,
          upload: UploadStatusSchema.cases.Idle.make({}),
        }).run(Command.interrupt(WatchSave), ...Array.flatMap(Option.toArray(card), sharing));
      },
    },
    view: (h, model) => {
      return h.main.class(styles.widget).children(
        WidgetAppCardSending(h, {
          props: {
            canUpload: h.props.canUpload,
            card: model.card,
            upload: model.upload,
          },
        }),
      );
    },
  })
  .pipe(Component.provide([ChooseMode.layer, OpenLink.layer, ShareThumbnails.layer, TrackGeneration.layer, UploadPhoto.layer, WatchSave.layer]));
