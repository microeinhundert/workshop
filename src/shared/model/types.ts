import type { Schema } from 'effect';

import type { BulkCounts } from '@/shared/model/view-models';

export type { BulkCounts, PromptDetails } from '@/shared/model/view-models';

/**
 * Free-form choices a user made while composing, keyed by option name.
 * Persisted records remain wire-compatible with the existing R2 data.
 */
export type Choices = Schema.JsonObject;

/**
 * The `file` argument of an attachment call: absent, or whatever JSON the host sent.
 * The attachment adapter validates it as a native file reference, so it can report a precise diagnostic.
 */
export type AttachmentFileInput = Schema.Json | undefined;

export type ImageRole = 'person' | 'reference' | 'scene';

export interface ImageReference {
  height?: number;
  id: string;
  key?: string;
  mime?: string;
  purpose?: string;
  size_bytes?: number;
  width?: number;
}

export interface OptionalReference extends ImageReference {
  key: string;
  purpose: string;
}

export interface ReferenceSet {
  person?: ImageReference;
  references?: OptionalReference[];
  scene?: ImageReference;
}

export interface ParentRef {
  draft_id: string;
  request_id: string;
}

export type BoundingBox = [number, number, number, number];

export interface LayoutRow {
  desc: string;
  from: null | string;
  id: string;
  src_bbox: BoundingBox | null;
  tgt_bbox: BoundingBox | null;
}

export interface Outfit {
  description: string;
  title: string;
}

export interface CompositionRecord extends ReferenceSet {
  boxes?: LayoutRow[];
  choices?: Choices;
  id: string;
  lastJob?: string;
  outfits?: Outfit[];
  parent?: null | ParentRef;
  prompt?: string;
  reference_mode?: null | string;
  resolution?: string;
  revision_instruction?: string;
  revision_pending?: boolean;
  updated?: string;
}

export interface GenerationInput extends ReferenceSet {
  boxes?: LayoutRow[];
  choices?: Choices;
  outfits: Outfit[];
  parent: null | ParentRef;
  prompt?: string;
  reference_mode: null | string;
  resolution: string;
}

export interface ProviderSubmission {
  bfl_id?: string;
  cost?: unknown;
  message?: string;
  polling_url?: string;
  status: string;
}

export interface ProviderObservation {
  details?: { error?: unknown };
  error?: unknown;
  progress?: unknown;
  result?: { sample?: string };
  status: string;
}

export interface GenerationRecord extends ProviderSubmission {
  aspect_ratio?: string;
  batch_id?: string;
  batch_index?: number;
  created?: string;
  deleted_at?: string;
  draft_id: string;
  error?: null | string;
  id: string;
  input?: Partial<GenerationInput>;
  progress?: unknown;
  resolution?: string;
  result_source_url?: string;
  submitted_prompt?: string;
}

export interface BulkSummary extends ParentRef {
  count: number;
  counts: BulkCounts;
  cover_request_id: null | string;
  created: null | string;
  kind: 'bulk';
  prompt: string;
  resolution: string;
  status: string;
}

export interface BulkRecord extends ParentRef {
  created?: string;
  deleted_at?: string;
  id: string;
  kind: 'bulk';
  members: string[];
  projection?: Pick<BulkSummary, 'counts' | 'cover_request_id' | 'status'>;
  snapshot?: CompositionRecord;
  status: string;
  submitted_prompt?: string;
}

export interface ImageBytes {
  data: Uint8Array;
  mime: string;
}

export interface Dimensions {
  height: number;
  width: number;
}

export interface NativeFile {
  download_url?: string;
  file_id?: string;
  file_name?: string;
  mime_type?: string;
}

/**
 * A provider credential encrypted at rest: Base64 ciphertext and initialization vector.
 */
export interface EncryptedCredential {
  data: string;
  iv: string;
}

/**
 * Every JSON record Studio keeps in R2: drafts, generation and bulk jobs, preview dimensions and the encrypted credential.
 */
export type StoredRecord = BulkRecord | CompositionRecord | Dimensions | EncryptedCredential | GenerationRecord;
