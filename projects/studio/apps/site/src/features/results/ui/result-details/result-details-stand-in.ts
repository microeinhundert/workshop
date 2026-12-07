import { Placeholder } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Array, DateTime } from 'effect';

import { ResultReferenceSchema } from '#src/features/results/model/result-references.ts';
import { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The stand-in for each reference while the details load: one row of the grid of tiles, the scene, the person and
 * one further reference.
 */
const STAND_IN_REFERENCES = Array.map(ResultReferenceSchema.fields.role.literals, (role, index) => {
  return {
    downloadUrl: '',
    imageNumber: index + 1,
    key: role,
    previewUrl: '',
    role,
    tag: `stand-in-${role}`,
  };
});

/**
 * The details the panel draws while they load: a square PNG with a prompt of typical length and a row of references,
 * held by the type checker to the schema the query answers with.
 */
export const STAND_IN_DETAILS = Placeholder.make(ResultInfoSchema, {
  created: DateTime.makeUnsafe(0),
  downloadUrl: '',
  draftId: DraftIdSchema.make('stand-in'),
  height: 1024,
  layout: [],
  lineage: [],
  mime: 'image/png',
  previewUrl: '',
  prompt: {
    source: 'submitted',
    text: 'A stand-in prompt of the length a prompt usually has, which keeps the place of the text while it loads.',
  },
  references: STAND_IN_REFERENCES,
  requestId: RequestIdSchema.make('stand-in'),
  size: 2_097_152,
  width: 1024,
});
