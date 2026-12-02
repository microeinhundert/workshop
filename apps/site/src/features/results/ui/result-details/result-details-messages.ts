import { UiSchema } from '@effect/ui';
import { MutationProgressSchema } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Schema } from 'effect';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the details' owner knows of the image's repeat: whether its submission runs or why it failed, and the
 * submitted repeat, if any, whose progress the details follow.
 */
export const ResultDetailsRepeatSchema = Schema.Struct({
  repeated: Schema.Option(GenerationRefSchema),
  submission: MutationProgressSchema,
});

/**
 * Props of {@link ResultDetails}: the generation they describe and what their owner knows of its repeat, which the
 * owner submits, since a repeat must outlive the panel the details stand in.
 */
export const ResultDetailsProps = Schema.Struct({
  address: GenerationRefSchema,
  repeat: ResultDetailsRepeatSchema,
});

/**
 * What happens in the details: the repeat button or the button that loads the details again was pressed.
 */
export const ResultDetailsMessage = UiSchema.TaggedEnum({
  ClickedRepeat: {},
  ClickedRetry: {},
});

/**
 * What the details tell their owner: the user asked to repeat the image.
 */
export const ResultDetailsEvents = UiSchema.TaggedEnum({
  RequestedRepeat: {},
});
