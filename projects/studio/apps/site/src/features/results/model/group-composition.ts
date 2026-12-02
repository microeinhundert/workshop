import { Array, Option, Struct } from 'effect';
import type { AsyncResult } from 'effect/reactivity';

import { isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import type { PromptDetails } from '#src/features/generations/model/prompt-details.ts';
import type { PromptCitations } from '#src/features/results/model/prompt-segments.ts';
import { resultPrompt } from '#src/features/results/model/result-prompt.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { queryNotice, type StreamFailure } from '#src/shared/model/call-failure.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';
import type { Dimensions } from '#src/shared/model/images.ts';
import type { PageNotice } from '#src/shared/model/page-notice.ts';

/**
 * A generation group's state.
 */
type GroupState = typeof GroupStateSchema.Type;

/**
 * The details of a finished generation.
 */
type ResultInfo = typeof ResultInfoSchema.Type;

/**
 * The composition every image of a group shares, as the group's page shows it: the prompt without its layout line,
 * the reference images and layout rows the prompt cites with the dimensions the rows place elements in, and the
 * image the layout is drawn on, once one is known.
 */
export interface SharedComposition {
  readonly details: Dimensions &
    PromptCitations & {
      readonly prompt: PromptDetails;
    };
  readonly image: Option.Option<string>;
}

/**
 * The fixed texts of a group's shared composition: its heading, the label of its prompt, and what it reports while
 * its reference images and layout are not shown.
 */
export const COMPOSITION_COPY = {
  awaiting: 'The reference images and the layout appear here once an image of this group is ready.',
  heading: 'Shared composition',
  loading: 'Loading the reference images and the layout…',
  promptLabel: 'Prompt',
  retry: 'Try again',
};

/**
 * The member whose details show the composition the group shares: the first ready one, since every member was
 * submitted with the group's prompt, references and resolution; none while no image of the group is ready.
 */
export const compositionMember = (group: GroupState): Option.Option<GenerationRef> => {
  const ready = Array.findFirst(group.items, (item) => {
    return isGenerationReady(item.status);
  });

  return Option.map(ready, Struct.pick(GENERATION_REF_KEYS));
};

/**
 * The composition as the group itself saved it: its prompt without the layout line, with no reference image or
 * layout row to cite yet, so the tags of the prompt stay text.
 */
const savedComposition = (group: GroupState): SharedComposition => {
  return {
    details: {
      height: 0,
      layout: [],
      prompt: resultPrompt(group.promptDetails).prompt,
      references: [],
      width: 0,
    },
    image: Option.none(),
  };
};

/**
 * The composition a group's page shows: the one the details of a ready member carry, with its reference images and
 * its layout drawn on that member's image, or the group's saved prompt alone while no such details are loaded.
 */
export const groupComposition = (group: GroupState, member: Option.Option<ResultInfo>): SharedComposition => {
  return Option.match(member, {
    onNone: () => {
      return savedComposition(group);
    },
    onSome: (info) => {
      return {
        details: info,
        image: Option.some(info.previewUrl),
      };
    },
  });
};

/**
 * What a group's page reports about the details of the member that shows its composition: that the reference images
 * and layout are loading, or why they could not load; nothing once they are shown.
 */
export const compositionNotice = (member: AsyncResult.AsyncResult<ResultInfo, StreamFailure>): Option.Option<PageNotice> => {
  return Option.map(queryNotice(member), (notice) => {
    if (notice.failed) {
      return notice;
    }

    return {
      failed: false,
      message: COMPOSITION_COPY.loading,
    };
  });
};
