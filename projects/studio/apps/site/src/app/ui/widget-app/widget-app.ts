import { Command, Component, Subscription } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Function, Option, Schema, Stream } from 'effect';

import { WidgetAppCard } from '#src/app/ui/widget-app/widget-app-card.ts';
import { openSiteLink, shareThumbnails, uploadPhoto } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { ThumbnailShareSchema, WidgetAppMessage, WidgetAppModel, WidgetAppProps } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { cardOf, thumbnailShareOf, uploadTarget } from '#src/app/ui/widget-app/widget-app-state.ts';
import { UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';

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
 * Shows the model the thumbnails of the draft the card shows, through `shareThumbnails`, which uploads nothing the
 * widget state records as shown already. The widget takes no action on the answer, so the command is silent.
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
 * Uploads the photo the user chose in the draft card and has the Studio save it in the card's slot, through
 * `uploadPhoto`; it answers the saved draft's tool result or the reason the photo was not saved.
 */
export class UploadPhoto extends Command.Service<UploadPhoto>()('@microeinhundert/studio-site/app/ui/widget-app/widget-app/UploadPhoto', {
  args: {
    draftId: DraftIdSchema,
    file: Schema.instanceOf(File),
    slot: UploadSlotSchema,
  },
  success: WidgetAppMessage,
}) {
  /**
   * The command answered by the MCP Apps bridge.
   */
  static readonly layer = this.toLayer(
    McpAppsBridge.useSync((mcpAppsBridge) => {
      return (upload) => {
        return uploadPhoto(mcpAppsBridge, upload);
      };
    }),
  );
}

/**
 * The widget a ChatGPT conversation shows for a Studio tool result, mounted client-only in the host's sandboxed frame:
 * it hears the tool result over the MCP Apps bridge and draws it as a card (`WidgetAppCard`). It only shows; every
 * change goes through the conversation but one: the draft card's upload control, whose photo the widget uploads to the
 * host and has the Studio save, telling the model once it is saved. It also asks the host to open links and, for a
 * draft card whose thumbnails are for the model, shows the model those thumbnails (`ShareThumbnails`).
 */
export const WidgetApp = Html.component({
  message: WidgetAppMessage,
  model: WidgetAppModel,
  name: 'WidgetApp',
  props: WidgetAppProps,
})
  .make({
    init: Function.constant({
      result: Option.none(),
      upload: UploadStatusSchema.cases.Idle.make({}),
    }),
    subscriptions: () => {
      return [TOOL_RESULTS];
    },
    update: {
      ChoseUploadFiles: ($, { files }) => {
        const upload = Option.zipWith(Array.head(files), uploadTarget($.model), (file, target) => {
          return {
            ...target,
            file,
          };
        });

        if (Option.isNone(upload)) {
          return $.model;
        }

        return $.evolve({
          upload: UploadStatusSchema.cases.Saving.make({}),
        }).run(UploadPhoto.make(upload.value));
      },
      FailedUploadPhoto: ($, { message }) => {
        return $.evolve({
          upload: UploadStatusSchema.cases.Failed.make({
            message,
          }),
        });
      },
      ReceivedToolResult: ($, { result }) => {
        const received = $.evolve({
          result: Option.some(result),
        });

        const share = thumbnailShareOf(result);

        if (Option.isNone(share)) {
          return received;
        }

        return received.run(ShareThumbnails.make(share.value));
      },
      RequestedOpenLink: ($, { url }) => {
        return $.run(
          OpenLink.make({
            origin: $.props.origin,
            url,
          }),
        );
      },
      SucceededUploadPhoto: ($, { result }) => {
        return $.evolve({
          result: Option.some(result),
          upload: UploadStatusSchema.cases.Idle.make({}),
        });
      },
    },
    view: (h, model) => {
      return h.main.class(styles.widget).children(
        WidgetAppCard(h, {
          onChooseFiles: (files) => {
            return WidgetAppMessage.ChoseUploadFiles({
              files,
            });
          },
          onOpenLink: (url) => {
            return WidgetAppMessage.RequestedOpenLink({
              url,
            });
          },
          props: {
            canUpload: h.props.canUpload,
            card: cardOf(model, h.props.origin),
            upload: model.upload,
          },
        }),
      );
    },
  })
  .pipe(Component.provide([OpenLink.layer, ShareThumbnails.layer, UploadPhoto.layer]));
