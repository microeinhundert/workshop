import { MAX_BULK_COUNT } from '../../domain/bulk-generation.js';
import { RESOLUTIONS } from '../../domain/generation-settings.js';
import { MAX_POLL_WAIT_SECONDS } from '../../application/polling-policy.js';

const bboxSchema = {
  type: 'array',
  items: { type: 'integer', minimum: 0, maximum: 1000 },
  minItems: 4,
  maxItems: 4,
};
const nullableBox = { anyOf: [bboxSchema, { type: 'null' }] };
const rowsSchema = {
  type: 'array',
  minItems: 1,
  maxItems: 64,
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      id: { type: 'string' },
      from: {
        anyOf: [
          { type: 'string', enum: ['ref_image_0', 'ref_image_1'] },
          { type: 'null' },
        ],
      },
      src_bbox: nullableBox,
      tgt_bbox: nullableBox,
      desc: { type: 'string' },
    },
    required: ['id', 'from', 'src_bbox', 'tgt_bbox', 'desc'],
  },
};
const specs = [
  [
    'compose_open',
    'Read connection and composition status for the conversational workflow',
    { draft_id: { type: 'string' } },
  ],
  ['compose_status', 'Read BFL connection status and saved compositions', {}],
  [
    'compose_generations',
    'List saved generations across all of the signed-in user’s drafts, with pagination and private preview links. Does not generate or charge.',
    { cursor: { type: 'string' } },
  ],
  [
    'compose_delete_generation',
    'Delete one generation’s saved image and history entry. Preserves drafts and reference images. Keeps a minimal deletion marker to prevent request-ID reuse. Does not cancel BFL jobs or refund charges. Use only when the user requests deletion of the selected generation.',
    { draft_id: { type: 'string' }, request_id: { type: 'string' } },
  ],
  ['compose_create', 'Create an empty composition draft', {}],
  [
    'compose_read',
    'Read a composition including all saved reference images and reference_map, mapping each key/purpose to its exact prompt tag and image number',
    { draft_id: { type: 'string' } },
  ],
  [
    'compose_attach_image',
    'Attach a user-uploaded chat photo to an existing draft as scene, person or an optional named reference (role reference, reference_key and purpose) using the native file input. Downloads and stores JPEG/PNG bytes, returns saved image ID and dimensions. Never generates or charges.',
    {
      draft_id: { type: 'string' },
      role: { type: 'string', enum: ['scene', 'person', 'reference'] },
      reference_key: {
        type: 'string',
        description:
          'For role reference: stable lowercase key, such as outfit. Reusing a key replaces that optional image in place.',
      },
      purpose: {
        type: 'string',
        description:
          'For role reference: what to take from this image, such as the coat fabric and cut. Required with reference_key for optional references.',
      },
      file: {
        type: 'object',
        properties: {
          download_url: { type: 'string' },
          file_id: { type: 'string' },
          mime_type: { type: 'string' },
          file_name: { type: 'string' },
        },
        required: ['download_url', 'file_id'],
        additionalProperties: false,
      },
    },
  ],
  [
    'compose_remove_reference',
    'Detach one optional named reference from the current draft. Preserves scene/person, old versions and shared image assets. Rebuild the complete prompt and boxes using the returned reference_map before generation. Does not generate or charge.',
    { draft_id: { type: 'string' }, reference_key: { type: 'string' } },
  ],
  [
    'compose_update',
    'Save creative choices, output resolution and a complete final-image prompt; does not generate',
    {
      draft_id: { type: 'string' },
      prompt: { type: 'string' },
      resolution: {
        type: 'string',
        enum: [...RESOLUTIONS],
        description:
          'Output resolution requested in chat; saved on this draft. Defaults to 2k for new/legacy drafts. Resolution classes are not exact pixel dimensions; match_input follows the first reference size. Does not generate or charge.',
      },
      boxes: rowsSchema,
      choices: { type: 'object' },
      outfits: {
        type: 'array',
        items: {
          type: 'object',
          properties: { title: { type: 'string' }, description: { type: 'string' } },
          required: ['title', 'description'],
        },
      },
    },
  ],
  [
    'compose_generate_bulk',
    'Submit a user-requested group of 1–50 paid BFL images using one frozen draft snapshot. Starts at most three unsubmitted members per call. When submission_remaining is true, call again with the SAME draft_id, request_id and count. Each member has a stable ID; never replace a group ID after an uncertain response. Count is required from the user; each image may incur a BFL charge.',
    {
      draft_id: { type: 'string' },
      request_id: { type: 'string' },
      count: { type: 'integer', minimum: 1, maximum: MAX_BULK_COUNT },
    },
  ],
  [
    'compose_bulk_status',
    'Read one saved generation group, progress counts and ordered member IDs without contacting BFL or submitting anything. Returns its single Studio group detail URL.',
    { draft_id: { type: 'string' }, request_id: { type: 'string' } },
  ],
  [
    'compose_poll_bulk',
    'Check up to three already-submitted members of a group. Never submits or charges. Continue with next_poll_cursor while polling.continue_polling is true. Queued slots require compose_generate_bulk with the original count and IDs. Deliver the group view_url.',
    {
      draft_id: { type: 'string' },
      request_id: { type: 'string' },
      poll_cursor: { type: 'integer', minimum: 0, maximum: MAX_BULK_COUNT - 1 },
    },
  ],
  [
    'compose_delete_bulk',
    'Delete a user-selected generation group and all its saved member images/history. Reserves all member IDs, including unsubmitted slots, to prevent future submission on retry. Does not cancel or refund provider jobs. Preserves drafts/references.',
    { draft_id: { type: 'string' }, request_id: { type: 'string' } },
  ],
  [
    'compose_generate',
    'Submit one paid FLUX 3 Image generation for this draft. Never retry with a different request_id after an uncertain response.',
    { draft_id: { type: 'string' }, request_id: { type: 'string' } },
  ],
  [
    'compose_history',
    'List saved generations of a draft with request IDs and lineage; use these IDs to select any version for prompt revision',
    { draft_id: { type: 'string' }, cursor: { type: 'string' } },
  ],
  [
    'compose_edit',
    'Prepare a fresh-version draft from a completed version’s saved prompt and original uploaded scene/person references. Never uses the generated output as an input. Revise the complete prompt and boxes with compose_update before compose_generate. Does not generate or charge.',
    {
      draft_id: { type: 'string' },
      source_request_id: { type: 'string' },
      instruction: { type: 'string' },
    },
  ],
  [
    'compose_result',
    'Get the private Studio image preview page (result.view_url) and download link for a completed image; return the view_url to the user. No new generation',
    { draft_id: { type: 'string' }, request_id: { type: 'string' } },
  ],
  [
    'compose_result_chunk',
    'Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.',
    {
      draft_id: { type: 'string' },
      request_id: { type: 'string' },
      offset: { type: 'integer', minimum: 0 },
    },
  ],
  [
    'compose_poll',
    'Poll an existing generation without submitting a new one. Set wait_seconds:20 to check periodically for up to 20 seconds. When polling.continue_polling is true, automatically call compose_poll again with the SAME IDs until Ready or a terminal failure; do not ask the user to refresh. At Ready, call compose_result and deliver its view_url.',
    {
      draft_id: { type: 'string' },
      request_id: { type: 'string' },
      wait_seconds: { type: 'integer', minimum: 0, maximum: MAX_POLL_WAIT_SECONDS },
    },
  ],
];
function toolList() {
  return specs.map(([name, description, properties]) => ({
    name,
    description,
    inputSchema: {
      type: 'object',
      properties,
      additionalProperties: false,
      required: Object.keys(properties).filter(
        (x) =>
          !(name === 'compose_open') &&
          !(
            name === 'compose_attach_image' && ['reference_key', 'purpose'].includes(x)
          ) &&
          !(name === 'compose_poll' && x === 'wait_seconds') &&
          !(name === 'compose_poll_bulk' && x === 'poll_cursor') &&
          !(
            ['compose_history', 'compose_generations'].includes(name) && x === 'cursor'
          ) &&
          !(
            name === 'compose_update' &&
            ['prompt', 'choices', 'outfits', 'boxes', 'resolution'].includes(x)
          ),
      ),
    },
    annotations: {
      readOnlyHint: [
        'compose_generations',
        'compose_bulk_status',
        'compose_open',
        'compose_status',
        'compose_read',
        'compose_history',
        'compose_result',
        'compose_result_chunk',
      ].includes(name),
      destructiveHint: ['compose_delete_generation', 'compose_delete_bulk'].includes(
        name,
      ),
      ...(['compose_delete_generation', 'compose_delete_bulk'].includes(name)
        ? { idempotentHint: true }
        : {}),
      openWorldHint: ['compose_generate', 'compose_generate_bulk'].includes(name),
    },
    ...(name === 'compose_attach_image'
      ? { _meta: { 'openai/fileParams': ['file'] } }
      : {}),
  }));
}

export { toolList };
