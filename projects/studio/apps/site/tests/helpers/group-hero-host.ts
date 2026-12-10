import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { LoadingRegion } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Option, Schema } from 'effect';

import { type GroupItemSchema, GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupHero } from '#src/features/results/ui/group-hero/group-hero.ts';
import { ViewerZoneSchema } from '#src/shared/client/viewer-zone.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { counts, group } from '#tests/helpers/group-states.ts';

/**
 * A ready image of the group at the given position, with its preview.
 */
const readyImage = (index: number): typeof GroupItemSchema.Type => {
  return {
    draftId: DraftIdSchema.make('draft'),
    error: Option.none(),
    imageUrl: `/preview/draft/job-${index}`,
    index,
    requestId: RequestIdSchema.make(`job-${index}`),
    status: 'Ready',
  };
};

/**
 * A settled group of two ready images.
 */
export const LOADED_GROUP = group({
  count: 2,
  counts: counts({
    ready: 2,
  }),
  items: [readyImage(1), readyImage(2)],
});

/**
 * A group that has no images yet.
 */
export const EMPTY_GROUP = group({
  count: 0,
  counts: counts({}),
});

/**
 * What the hero is given: its group, whether it stands in for a group still loading, whether it is refreshing and the
 * viewer's zone.
 */
export const HeroHostProps = Schema.Struct({
  group: GroupStateSchema,
  isPlaceholder: Schema.Boolean,
  isRefreshing: Schema.Boolean,
  zone: ViewerZoneSchema,
});

/**
 * The presses the hero reports.
 */
const HeroHostMessage = UiSchema.TaggedEnum({
  PressedDelete: {},
  PressedRefresh: {},
});

/**
 * A component that draws the hero of its group in a loading region, as its page does, and shows the press it last
 * heard.
 */
export const HeroHost = Html.component({
  message: HeroHostMessage,
  model: Schema.Struct({
    pressed: Schema.String,
  }),
  name: 'HeroHost',
  props: HeroHostProps,
}).make({
  init: () => {
    return {
      pressed: 'nothing',
    };
  },
  update: {
    PressedDelete: ($) => {
      return $.evolve({
        pressed: 'delete',
      });
    },
    PressedRefresh: ($) => {
      return $.evolve({
        pressed: 'refresh',
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.output.id('pressed').children(`Pressed ${model.pressed}`),
      LoadingRegion(h, {
        props: {
          isLoading: h.props.isPlaceholder,
          label: 'Loading the group',
        },
        view: [
          GroupHero(h, {
            addition: [],
            onDelete: HeroHostMessage.PressedDelete(),
            onRefresh: HeroHostMessage.PressedRefresh(),
            props: h.props,
          }),
        ],
      }),
    );
  },
});

/**
 * The props of a hero of the given group, its stand-in when `isPlaceholder`, that is not refreshing, in the viewer's
 * zone when one is given.
 */
export const heroOf = (shown: typeof GroupStateSchema.Type, isPlaceholder = false, zone: typeof ViewerZoneSchema.Type = Option.none()) => {
  return {
    group: shown,
    isPlaceholder,
    isRefreshing: false,
    zone,
  };
};
