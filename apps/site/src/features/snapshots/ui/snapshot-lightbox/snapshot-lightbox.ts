import { Command, Component, Router } from '@effect/ui';
import { Html, HtmlSubscription } from '@effect/ui/html';
import { SnapshotDownloadOffer, snapshotDownloadOffer } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import { Modal } from '@studio/ui/shared/ui/modal/modal.ts';
import { Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { originalHref } from '#src/features/snapshots/client/snapshot-file-links.ts';
import { SnapshotDetail } from '#src/features/snapshots/client/snapshot-queries.ts';
import { SnapshotLightboxDialog } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-dialog.ts';
import { LIGHTBOX_ID, SnapshotLightboxEvents, SnapshotLightboxMessage, SnapshotLightboxModel, SnapshotLightboxProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';

/**
 * The keys the lightbox listens for, also behind its modal: the arrows for the neighbours, C for the ID and D for the
 * original.
 */
const SHORTCUTS = [
  {
    key: 'ArrowLeft',
    message: SnapshotLightboxMessage.RequestedPrevious(),
    whileModal: true,
  },
  {
    key: 'c',
    message: SnapshotLightboxMessage.RequestedCopyId(),
    whileModal: true,
  },
  {
    key: 'C',
    message: SnapshotLightboxMessage.RequestedCopyId(),
    whileModal: true,
  },
  {
    key: 'ArrowRight',
    message: SnapshotLightboxMessage.RequestedNext(),
    whileModal: true,
  },
  {
    key: 'd',
    message: SnapshotLightboxMessage.RequestedDownload(),
    whileModal: true,
  },
];

/**
 * The lightbox of one snapshot, a modal dialog over the gallery (the kit `Dialog` of `Modal`): the photograph fitted to
 * the window with pan and zoom, and beside it a details panel, a sheet on a phone. It fetches the snapshot's detail
 * lazily, only for the snapshot it shows, and shows the gallery's thumbnail and title until it arrives. The arrow keys
 * ask for the previous and the next snapshot, Escape and its close button for its close, C and its Copy ID button for the
 * copy of its snapshot's ID, and `D` downloads the original while it is on offer; the keys are off while a text field has
 * focus. It tells its page what it asks (`RequestedClose`, `RequestedCopyId`, `RequestedNext`, `RequestedPrevious`) and when its
 * close played out (`Closed`), and keeps the snapshot it shows in props until then.
 */
export const SnapshotLightboxNoDeps = Html.component({
  events: SnapshotLightboxEvents,
  message: SnapshotLightboxMessage,
  model: SnapshotLightboxModel,
  name: 'SnapshotLightbox',
  props: SnapshotLightboxProps,
  queries: {
    detail: {
      args: ({ props }) => {
        return Option.getOrUndefined(
          Option.map(props.id, (id) => {
            return {
              id,
            };
          }),
        );
      },
      dropPrevious: true,
      query: SnapshotDetail,
    },
  },
}).make({
  init: Function.constant({
    isPanelOpen: true,
  }),
  subscriptions: ($) => {
    return [$.props.isOpen && HtmlSubscription.shortcuts(SHORTCUTS)];
  },
  update: {
    OpenedPanel: ($) => {
      return $.evolve({
        isPanelOpen: true,
      });
    },
    RequestedClosePanel: ($) => {
      return $.evolve({
        isPanelOpen: false,
      });
    },
    RequestedCloseSnapshot: ($) => {
      return $.emit(SnapshotLightboxEvents.RequestedClose());
    },
    RequestedCopyId: ($) => {
      return $.emit(SnapshotLightboxEvents.RequestedCopyId());
    },
    RequestedDownload: ($) => {
      const original = Option.filter(AsyncResult.value($.queries.detail), (detail) => {
        return SnapshotDownloadOffer.guards.Original(snapshotDownloadOffer(detail, $.props.licenceMode));
      });

      if (Option.isNone(original)) {
        return $.model;
      }

      return $.run(
        Router.Load.make({
          href: originalHref({
            id: original.value.id,
            licenceMode: $.props.licenceMode,
            variant: 'original',
          }),
        }).pipe(Command.asNoop),
      );
    },
    RequestedNext: ($) => {
      if (!$.props.hasNext) {
        return $.model;
      }

      return $.emit(SnapshotLightboxEvents.RequestedNext());
    },
    RequestedPrevious: ($) => {
      if (!$.props.hasPrevious) {
        return $.model;
      }

      return $.emit(SnapshotLightboxEvents.RequestedPrevious());
    },
    SettledClose: ($) => {
      return $.emit(SnapshotLightboxEvents.Closed());
    },
  },
  view: (h, model) => {
    const { card, hasNext, hasPrevious, id, isOpen, licenceMode } = h.props;

    return Modal(h, {
      onClose: SnapshotLightboxMessage.RequestedCloseSnapshot(),
      onClosed: SnapshotLightboxMessage.SettledClose(),
      props: {
        id: LIGHTBOX_ID,
        open: isOpen,
      },
      view: (parts) => {
        return SnapshotLightboxDialog(h, {
          parts,
          props: {
            card,
            hasNext,
            hasPrevious,
            id,
            isOpen: model.isPanelOpen,
            licenceMode,
            result: h.queries.detail,
          },
        });
      },
    });
  },
});

/**
 * The lightbox with the query it needs, answered through the Studio RPC client the entry provides.
 */
export const SnapshotLightbox = SnapshotLightboxNoDeps.pipe(Component.provide(SnapshotDetail.layer));
