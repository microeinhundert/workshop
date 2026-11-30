import type { AlertDialogParts } from '@effect/ui-kit';
import { Html } from '@effect/ui/html';
import { CloseIcon } from '@studio/icons/shared/ui/close.ts';
import { SlidersIcon } from '@studio/icons/shared/ui/sliders.ts';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { Eyebrow } from '@studio/ui/shared/ui/eyebrow/eyebrow.ts';
import { IconButton } from '@studio/ui/shared/ui/icon-button/icon-button.ts';
import { Modal, ModalIdSchema, ModalPanel } from '@studio/ui/shared/ui/modal/modal.ts';
import { Array, Function, Number, Option, pipe } from 'effect';

import { activeFiltersOf } from '#src/features/snapshots/model/snapshot-active-filters.ts';
import { SnapshotFilterDialogEvents, SnapshotFilterDialogMessage, SnapshotFilterDialogModel, SnapshotFilterDialogProps } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog-messages.ts';
import { SnapshotFilters } from '#src/features/snapshots/ui/snapshot-filters/snapshot-filters.ts';
import type { SnapshotFilterName } from '#src/shared/model/snapshot-query.ts';

import styles from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog.module.css';

/**
 * The id of the dialog, which a page's selectors name.
 */
const DIALOG_ID = ModalIdSchema.make('snapshot-filters-dialog');

/**
 * Options of {@link SnapshotFilterDialogHead}: the parts of the kit's `Dialog` it draws with.
 */
interface SnapshotFilterDialogHeadOptions {
  readonly parts: AlertDialogParts;
}

/**
 * Options of {@link SnapshotFilterDialogPanel}: the parts of the kit's `Dialog` it draws with, and the dialog's props
 * with which select has its popup open, as its `props`.
 */
interface SnapshotFilterDialogPanelOptions {
  readonly parts: AlertDialogParts;
  readonly props: typeof SnapshotFilterDialogProps.Type & {
    readonly openChoice: Option.Option<SnapshotFilterName>;
  };
}

/**
 * The panel's head: the eyebrow and the title that name the dialog, and the button that closes it.
 */
const SnapshotFilterDialogHead = (h: Html.H<typeof SnapshotFilterDialogMessage.Type>, options: SnapshotFilterDialogHeadOptions) => {
  return h.div.class(styles.head).children(
    h.div.class(styles.heading).children(
      Eyebrow(h, {
        props: {
          isCompact: true,
        },
      }).children('SNAPSHOT FINDER'),
      options.parts.title(h.h2.class(styles.title)).children('Search and filters'),
    ),
    options.parts
      .close(
        IconButton(h, {
          props: {
            label: 'Close filters',
            type: 'button',
          },
        }),
      )
      .children(CloseIcon(h)),
  );
};

/**
 * The filters of the dialog's panel, which send the dialog's messages: a changed filter, a select's popup that opens or
 * closes, the save of the defaults and, as the form is submitted, the close of the dialog.
 */
const SnapshotFilterDialogFilters = (h: Html.H<typeof SnapshotFilterDialogMessage.Type>, options: SnapshotFilterDialogPanelOptions) => {
  return SnapshotFilters(h, {
    onChange: SnapshotFilterDialogMessage.ChangedFilter,
    onCloseChoice: (name) => {
      return SnapshotFilterDialogMessage.ClosedChoice({
        name,
      });
    },
    onOpenChoice: (name) => {
      return SnapshotFilterDialogMessage.OpenedChoice({
        name,
      });
    },
    onSaveDefaults: SnapshotFilterDialogMessage.ClickedSaveDefaults(),
    onSubmit: SnapshotFilterDialogMessage.RequestedCloseFilters(),
    props: {
      isSavedAsDefaults: options.props.isSavedAsDefaults,
      openChoice: options.props.openChoice,
      query: options.props.query,
    },
  });
};

/**
 * The panel of the dialog: its head and the filters, which apply as they change.
 */
const SnapshotFilterDialogPanel = (h: Html.H<typeof SnapshotFilterDialogMessage.Type>, options: SnapshotFilterDialogPanelOptions) => {
  return ModalPanel(h, {
    parts: options.parts,
    props: {
      isWide: true,
    },
    view: [SnapshotFilterDialogHead(h, options), SnapshotFilterDialogFilters(h, options)],
  });
};

/**
 * Options of {@link SnapshotFilterDialogCount}: the dialog's props.
 */
interface SnapshotFilterDialogCountOptions {
  readonly props: typeof SnapshotFilterDialogProps.Type;
}

/**
 * The number of filters that narrow the search; none while none does.
 */
const activeCount = (options: SnapshotFilterDialogCountOptions) => {
  return pipe(activeFiltersOf(options.props.query).length, Option.liftPredicate(Number.isGreaterThan(0)));
};

/**
 * The number of filters that narrow the search, beside the button's name; nothing while none does.
 */
const SnapshotFilterDialogCount = (h: Html.H<typeof SnapshotFilterDialogMessage.Type>, options: SnapshotFilterDialogCountOptions) => {
  return pipe(
    activeCount(options),
    Option.toArray,
    Array.map((count) => {
      return h.span.class(styles.count).children(`${count}`);
    }),
  );
};

/**
 * The button's accessible name, which a browser and a scene read alike: "Filters", and "Filters, 2 active" while two
 * filters narrow the search, since the count is a badge beside the name, not a word of it.
 */
const filtersLabel = (options: SnapshotFilterDialogCountOptions) => {
  return Option.match(activeCount(options), {
    onNone: Function.constant('Filters'),
    onSome: (count) => {
      return `Filters, ${count} active`;
    },
  });
};

/**
 * The button named "Filters", or "Filters, 2 active" with the count of the filters that narrow the search, that opens the dialog.
 */
const SnapshotFilterDialogOpen = (h: Html.H<typeof SnapshotFilterDialogMessage.Type>, options: SnapshotFilterDialogCountOptions) => {
  return Button(h, {
    onPress: SnapshotFilterDialogMessage.ClickedOpen(),
    props: {
      type: 'button',
      variant: 'secondary',
    },
  })
    .id('open-snapshot-filters')
    .attr('aria-label', filtersLabel(options))
    .children(SlidersIcon(h), 'Filters', ...SnapshotFilterDialogCount(h, options));
};

/**
 * The search and filter dialog of the Snapshot Finder (`#snapshot-filters-dialog`): a button named "Filters", which
 * shows how many filters narrow the search, opens a modal dialog that holds the whole search form, the free text with
 * the scene chips, every filter as a select with an icon of its own, the camera model and "Save as my defaults". The
 * filters apply as they change, so the page behind the dialog already shows the results: Escape, the close button and
 * "Show results" only close it, and focus goes back to the button. Each change the dialog asks the page to write to its
 * address (`RequestedFilter`), and the save of the defaults is the page's too (`RequestedSaveDefaults`). A restored page
 * shows the dialog closed.
 */
export const SnapshotFilterDialog = Html.component({
  events: SnapshotFilterDialogEvents,
  message: SnapshotFilterDialogMessage,
  model: SnapshotFilterDialogModel,
  name: 'SnapshotFilterDialog',
  props: SnapshotFilterDialogProps,
  restore: () => {
    return {
      isOpen: false,
      openChoice: Option.none(),
    };
  },
}).make({
  init: () => {
    return {
      isOpen: false,
      openChoice: Option.none(),
    };
  },
  update: {
    ChangedFilter: ($, { name, value }) => {
      return $.emit(
        SnapshotFilterDialogEvents.RequestedFilter({
          name,
          value,
        }),
      );
    },
    ClickedOpen: ($) => {
      return $.evolve({
        isOpen: true,
      });
    },
    ClickedSaveDefaults: ($) => {
      return $.emit(SnapshotFilterDialogEvents.RequestedSaveDefaults());
    },
    ClosedChoice: ($, { name }) => {
      return $.evolve({
        openChoice: (open) => {
          return Option.filter(open, (current) => {
            return current !== name;
          });
        },
      });
    },
    OpenedChoice: ($, { name }) => {
      return $.evolve({
        openChoice: Option.some(name),
      });
    },
    RequestedCloseFilters: ($) => {
      return $.evolve({
        isOpen: false,
        openChoice: Option.none(),
      });
    },
  },
  view: (h, model) => {
    return h.div.class(styles.root).children(
      SnapshotFilterDialogOpen(h, {
        props: h.props,
      }),
      Modal(h, {
        onClose: SnapshotFilterDialogMessage.RequestedCloseFilters(),
        props: {
          id: DIALOG_ID,
          open: model.isOpen,
        },
        view: (dialog) => {
          return SnapshotFilterDialogPanel(h, {
            parts: dialog,
            props: {
              ...h.props,
              openChoice: model.openChoice,
            },
          });
        },
      }),
    );
  },
});
