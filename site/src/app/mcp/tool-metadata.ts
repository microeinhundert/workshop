/**
 * Public tool names, in the order `tools/list` presents them.
 */
export const TOOL_NAMES = [
  'compose_open',
  'compose_status',
  'compose_create',
  'compose_generations',
  'compose_delete_generation',
  'compose_read',
  'compose_attach_image',
  'compose_remove_reference',
  'compose_update',
  'compose_history',
  'compose_edit',
  'compose_generate',
  'compose_result',
  'compose_result_chunk',
  'compose_poll',
  'compose_generate_bulk',
  'compose_bulk_status',
  'compose_delete_bulk',
  'compose_poll_bulk',
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

interface ToolMetadata {
  readonly _meta?: Record<string, readonly string[]>;
  readonly annotations: Record<string, boolean>;
  readonly description: string;
}

/**
 * Host annotations and descriptions; schemas live in tool-contracts.ts.
 */
export const toolMetadata = {
  compose_attach_image: {
    _meta: {
      'openai/fileParams': ['file'],
    },
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description:
      'Attach a user-uploaded chat photo to an existing draft as scene, person or an optional named reference (role reference, reference_key and purpose) using the native file input. Downloads and stores JPEG/PNG bytes, returns saved image ID and dimensions. Never generates or charges.',
  },
  compose_bulk_status: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'Read one saved generation group, progress counts and ordered member IDs without contacting BFL or submitting anything. Returns its single Studio group detail URL.',
  },
  compose_create: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description: 'Create an empty composition draft',
  },
  compose_delete_bulk: {
    annotations: {
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description:
      'Delete a user-selected generation group and all its saved member images/history. Reserves all member IDs, including unsubmitted slots, to prevent future submission on retry. Does not cancel or refund provider jobs. Preserves drafts/references.',
  },
  compose_delete_generation: {
    annotations: {
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description:
      'Delete one generation’s saved image and history entry. Preserves drafts and reference images. Keeps a minimal deletion marker to prevent request-ID reuse. Does not cancel BFL jobs or refund charges. Use only when the user requests deletion of the selected generation.',
  },
  compose_edit: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description:
      'Prepare a fresh-version draft from a completed version’s saved prompt and original uploaded scene/person references. Never uses the generated output as an input. Revise the complete prompt and boxes with compose_update before compose_generate. Does not generate or charge.',
  },
  compose_generate: {
    annotations: {
      destructiveHint: false,
      openWorldHint: true,
      readOnlyHint: false,
    },
    description: 'Submit one paid FLUX 3 Image generation for this draft. Never retry with a different request_id after an uncertain response.',
  },
  compose_generate_bulk: {
    annotations: {
      destructiveHint: false,
      openWorldHint: true,
      readOnlyHint: false,
    },
    description:
      'Submit a user-requested group of 1–50 paid BFL images using one frozen draft snapshot. Starts at most three unsubmitted members per call. When submission_remaining is true, call again with the SAME draft_id, request_id and count. Each member has a stable ID; never replace a group ID after an uncertain response. Count is required from the user; each image may incur a BFL charge.',
  },
  compose_generations: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'List saved generations across all of the signed-in user’s drafts, with pagination and private preview links. Does not generate or charge.',
  },
  compose_history: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'List saved generations of a draft with request IDs and lineage; use these IDs to select any version for prompt revision',
  },
  compose_open: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'Read connection and composition status for the conversational workflow',
  },
  compose_poll: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description:
      'Poll an existing generation without submitting a new one. Set wait_seconds:20 to check periodically for up to 20 seconds. When polling.continue_polling is true, automatically call compose_poll again with the SAME IDs until Ready or a terminal failure; do not ask the user to refresh. At Ready, call compose_result and deliver its view_url.',
  },
  compose_poll_bulk: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description:
      'Check up to three already-submitted members of a group. Never submits or charges. Continue with next_poll_cursor while polling.continue_polling is true. Queued slots require compose_generate_bulk with the original count and IDs. Deliver the group view_url.',
  },
  compose_read: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'Read a composition including all saved reference images and reference_map, mapping each key/purpose to its exact prompt tag and image number',
  },
  compose_remove_reference: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description:
      'Detach one optional named reference from the current draft. Preserves scene/person, old versions and shared image assets. Rebuild the complete prompt and boxes using the returned reference_map before generation. Does not generate or charge.',
  },
  compose_result: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'Get the private Studio image preview page (result.view_url) and download link for a completed image; return the view_url to the user. No new generation',
  },
  compose_result_chunk: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.',
  },
  compose_status: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: true,
    },
    description: 'Read BFL connection status and saved compositions',
  },
  compose_update: {
    annotations: {
      destructiveHint: false,
      openWorldHint: false,
      readOnlyHint: false,
    },
    description: 'Save creative choices, output resolution and a complete final-image prompt; does not generate',
  },
} as const satisfies Record<ToolName, ToolMetadata>;
