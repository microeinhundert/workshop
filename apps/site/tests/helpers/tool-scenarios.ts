import { Effect, MutableRef, type Schema } from 'effect';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { CAPTION, imageFile, layout } from '#tests/helpers/draft-inputs.ts';
import type { ProviderState } from '#tests/helpers/studio-network.ts';
import type { Tool } from '#tests/helpers/tool-calls.ts';
import type { ToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * Named reference image to attach; each part defaults to the fixture's outfit.
 */
interface ReferenceOptions {
  readonly fileRole?: string;
  readonly key?: string;
  readonly purpose?: string;
}

/**
 * What the scenario builders need from the fixture.
 */
interface ScenarioContext {
  readonly connect: Effect.Effect<void>;
  readonly state: ProviderState;
  readonly tool: Tool;
}

/**
 * A draft as the Studio answers an attachment to it.
 */
type AttachedDraft = ToolSuccess<'compose_attach_image'>;

/**
 * A draft ready to generate and the reference of its first generation.
 */
interface PreparedDraft {
  readonly draft: AttachedDraft;
  readonly ref: WireRef;
}

/**
 * Builders that bring a test from an empty Studio to a draft, a submission or a stored result.
 */
export interface Scenarios {
  readonly attach: (id: string, role: string) => Effect.Effect<AttachedDraft, Schema.SchemaError>;
  readonly attachReference: (id: string, options?: ReferenceOptions) => Effect.Effect<AttachedDraft, Schema.SchemaError>;
  readonly completed: Effect.Effect<PreparedDraft, Schema.SchemaError>;
  readonly draftWithImages: Effect.Effect<AttachedDraft, Schema.SchemaError>;
  readonly prepared: Effect.Effect<PreparedDraft, Schema.SchemaError>;
  readonly submitted: Effect.Effect<PreparedDraft, Schema.SchemaError>;
}

/**
 * Attaches the fixture image of a role to a draft.
 */
const createAttach = (tool: Tool): Scenarios['attach'] => {
  return (id: string, role: string) => {
    return tool('compose_attach_image', {
      draftId: id,
      file: imageFile(role),
      role,
    });
  };
};

/**
 * Attaches an optional named reference image to a draft.
 */
const createAttachReference = (tool: Tool): Scenarios['attachReference'] => {
  return (id: string, { fileRole = 'outfit', key = 'outfit', purpose = 'Use the clothing cut and fabric' }: ReferenceOptions = {}) => {
    return tool('compose_attach_image', {
      draftId: id,
      file: imageFile(fileRole),
      purpose,
      referenceKey: key,
      role: 'reference',
    });
  };
};

/**
 * Creates a draft with its scene and person attached.
 */
const createDraftWithImages = (tool: Tool): Scenarios['draftWithImages'] => {
  const attach = createAttach(tool);

  return Effect.gen(function* () {
    const draft = yield* tool('compose_create');
    yield* attach(draft.id, 'scene');

    return yield* attach(draft.id, 'person');
  });
};

/**
 * Connects and creates a draft that is ready to generate.
 */
const createPrepared = ({ connect, tool }: ScenarioContext): Scenarios['prepared'] => {
  const draftWithImages = createDraftWithImages(tool);

  return Effect.gen(function* () {
    yield* connect;
    const draft = yield* draftWithImages;
    yield* tool('compose_update', {
      answers: {
        generationMode: {
          id: 'walk_through',
          label: 'Walk through',
        },
      },
      boxes: layout(),
      draftId: draft.id,
      prompt: CAPTION,
    });

    const ref: WireRef = {
      draftId: draft.id,
      requestId: 'request-1',
    };

    return {
      draft,
      ref,
    };
  });
};

/**
 * Prepares a draft and submits its first generation.
 */
const createSubmitted = (context: ScenarioContext): Scenarios['submitted'] => {
  const prepared = createPrepared(context);

  return Effect.gen(function* () {
    const setup = yield* prepared;
    yield* context.tool('compose_generate', setup.ref);

    return setup;
  });
};

/**
 * Submits a generation, lets the provider finish it and polls it to a stored result.
 */
const createCompleted = (context: ScenarioContext): Scenarios['completed'] => {
  const submitted = createSubmitted(context);

  return Effect.gen(function* () {
    const setup = yield* submitted;
    MutableRef.set(context.state.ready, true);
    yield* context.tool('compose_poll', setup.ref);

    return setup;
  });
};

/**
 * Builders that bring a test from an empty Studio to a draft, a submission or a stored result.
 */
export const scenarios = (context: ScenarioContext): Scenarios => {
  return {
    attach: createAttach(context.tool),
    attachReference: createAttachReference(context.tool),
    completed: createCompleted(context),
    draftWithImages: createDraftWithImages(context.tool),
    prepared: createPrepared(context),
    submitted: createSubmitted(context),
  };
};
