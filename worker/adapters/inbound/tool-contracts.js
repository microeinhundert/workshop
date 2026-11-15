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
  ['compose_create', 'Create an empty composition draft', {}],
  [
    'compose_read',
    'Read a composition including scene and person images',
    { draft_id: { type: 'string' } },
  ],
  [
    'compose_attach_image',
    'Attach a user-uploaded chat photo to an existing draft as scene or person. Preferred for conversation attachments: pass the native file input, not base64 or a path. Downloads and stores JPEG/PNG bytes, returns saved image ID and dimensions. Never generates or charges.',
    {
      draft_id: { type: 'string' },
      role: { type: 'string', enum: ['scene', 'person'] },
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
    'compose_upload',
    'Attach raw base64 JPEG/PNG bytes to the scene or person slot. For chat file attachments prefer compose_attach_image. Never pass paths, file IDs, URLs or data URLs as data.',
    {
      draft_id: { type: 'string' },
      role: { type: 'string', enum: ['scene', 'person'] },
      data: { type: 'string' },
      mime: { type: 'string' },
    },
  ],
  [
    'compose_update',
    'Save creative choices and a complete five-paragraph prompt; does not generate',
    {
      draft_id: { type: 'string' },
      prompt: { type: 'string' },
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
    'compose_generate',
    'Submit one paid FLUX 3 Image generation for this draft. Never retry with a different request_id after an uncertain response.',
    { draft_id: { type: 'string' }, request_id: { type: 'string' } },
  ],
  [
    'compose_history',
    'List saved generations of a draft with request IDs and lineage; use these IDs to select any image for follow-up editing',
    { draft_id: { type: 'string' }, cursor: { type: 'string' } },
  ],
  [
    'compose_edit',
    'Start a follow-up draft using any completed generation as the base image and preserving the original person reference. Does not generate or charge.',
    {
      draft_id: { type: 'string' },
      source_request_id: { type: 'string' },
      instruction: { type: 'string' },
    },
  ],
  [
    'compose_result',
    'Get a completed image download link without returning image bytes; no new generation',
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
    'Check an existing BFL job and cache its result; returns small status metadata, never inline image bytes or a new generation',
    { draft_id: { type: 'string' }, request_id: { type: 'string' } },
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
          !(name === 'compose_history' && x === 'cursor') &&
          !(
            name === 'compose_update' &&
            ['prompt', 'choices', 'outfits', 'boxes'].includes(x)
          ),
      ),
    },
    annotations: {
      readOnlyHint: [
        'compose_open',
        'compose_status',
        'compose_read',
        'compose_history',
        'compose_result',
        'compose_result_chunk',
      ].includes(name),
      destructiveHint: false,
      openWorldHint: name === 'compose_generate',
    },
    ...(name === 'compose_attach_image'
      ? { _meta: { 'openai/fileParams': ['file'] } }
      : {}),
  }));
}

export { toolList };
