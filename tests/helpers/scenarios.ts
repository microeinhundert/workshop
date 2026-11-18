import { MutableRef } from 'effect';

import type { WireRef } from './addresses.ts';
import { CAPTION, imageFile, layout } from './images.ts';
import type { ProviderState } from './provider-stub.ts';
import type { Tool } from './tool-calls.ts';

/**
 * Named reference image to attach; each part defaults to the fixture's outfit.
 */
export interface ReferenceOptions {
  readonly fileRole?: string;
  readonly key?: string;
  readonly purpose?: string;
}

/**
 * What the scenario builders need from the fixture.
 */
interface ScenarioContext {
  readonly connect: () => Promise<void>;
  readonly state: ProviderState;
  readonly tool: Tool;
}

/**
 * Attaches the fixture image of a role to a draft.
 */
const createAttach = (tool: Tool) => {
  return async (id: string, role: string): Promise<any> => {
    return await tool('compose_attach_image', { draft_id: id, file: imageFile(role), role });
  };
};

/**
 * Attaches an optional named reference image to a draft.
 */
const createAttachReference = (tool: Tool) => {
  return async (id: string, { fileRole = 'outfit', key = 'outfit', purpose = 'Use the clothing cut and fabric' }: ReferenceOptions = {}): Promise<any> => {
    return await tool('compose_attach_image', { draft_id: id, file: imageFile(fileRole), purpose, reference_key: key, role: 'reference' });
  };
};

/**
 * Creates a draft with its scene and person attached.
 */
const createDraftWithImages = (tool: Tool) => {
  const attach = createAttach(tool);

  return async (): Promise<any> => {
    const draft = await tool('compose_create');
    await attach(draft.id, 'scene');

    return await attach(draft.id, 'person');
  };
};

/**
 * Connects and creates a draft that is ready to generate.
 */
const createPrepared = ({ connect, tool }: ScenarioContext) => {
  const draftWithImages = createDraftWithImages(tool);

  return async () => {
    await connect();
    const draft = await draftWithImages();
    await tool('compose_update', { boxes: layout(), draft_id: draft.id, prompt: CAPTION });
    const ref: WireRef = { draft_id: draft.id, request_id: 'request-1' };

    return { draft, ref };
  };
};

/**
 * Prepares a draft and submits its first generation.
 */
const createSubmitted = (context: ScenarioContext) => {
  const prepared = createPrepared(context);

  return async () => {
    const setup = await prepared();
    await context.tool('compose_generate', setup.ref);

    return setup;
  };
};

/**
 * Submits a generation, lets the provider finish it and polls it to a stored result.
 */
const createCompleted = (context: ScenarioContext) => {
  const submitted = createSubmitted(context);

  return async () => {
    const setup = await submitted();
    MutableRef.set(context.state.ready, true);
    await context.tool('compose_poll', setup.ref);

    return setup;
  };
};

/**
 * Builders that bring a test from an empty Studio to a draft, a submission or a stored result.
 */
export const scenarios = (context: ScenarioContext) => {
  return {
    attach: createAttach(context.tool),
    attachReference: createAttachReference(context.tool),
    completed: createCompleted(context),
    draftWithImages: createDraftWithImages(context.tool),
    prepared: createPrepared(context),
    submitted: createSubmitted(context),
  };
};
