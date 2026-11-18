import type { BulkCounts } from '@/shared/model/view-models';
export type { BulkCounts, PromptDetails } from '@/shared/model/view-models';
/** Persisted records remain wire-compatible with the existing R2 data. */
export type Choices = Record<string, unknown>;
export type ImageRole = 'scene' | 'person' | 'reference';
export interface ImageReference {
  id: string;
  mime?: string;
  width?: number;
  height?: number;
  size_bytes?: number;
  key?: string;
  purpose?: string;
}
export interface OptionalReference extends ImageReference {
  key: string;
  purpose: string;
}
export interface ReferenceSet {
  scene?: ImageReference;
  person?: ImageReference;
  references?: OptionalReference[];
}
export interface ParentRef {
  draft_id: string;
  request_id: string;
}
export type BoundingBox = [number, number, number, number];
export interface LayoutRow {
  id: string;
  from: string | null;
  src_bbox: BoundingBox | null;
  tgt_bbox: BoundingBox | null;
  desc: string;
}
export interface Outfit {
  title: string;
  description: string;
}
export interface CompositionRecord extends ReferenceSet {
  id: string;
  resolution?: string;
  choices?: Choices;
  prompt?: string;
  boxes?: LayoutRow[];
  outfits?: Outfit[];
  parent?: ParentRef | null;
  reference_mode?: string | null;
  revision_pending?: boolean;
  revision_instruction?: string;
  updated?: string;
  lastJob?: string;
}
export interface GenerationInput extends ReferenceSet {
  resolution: string;
  prompt?: string;
  boxes?: LayoutRow[];
  parent: ParentRef | null;
  choices?: Choices;
  outfits: Outfit[];
  reference_mode: string | null;
}
export interface ProviderSubmission {
  status: string;
  bfl_id?: string;
  polling_url?: string;
  cost?: unknown;
  message?: string;
}
export interface ProviderObservation {
  status: string;
  progress?: unknown;
  error?: unknown;
  details?: { error?: unknown };
  result?: { sample?: string };
}
export interface GenerationRecord extends ProviderSubmission {
  id: string;
  draft_id: string;
  created?: string;
  input?: Partial<GenerationInput>;
  submitted_prompt?: string;
  resolution?: string;
  aspect_ratio?: string;
  result_source_url?: string;
  progress?: unknown;
  error?: string | null;
  deleted_at?: string;
  batch_id?: string;
  batch_index?: number;
}
export interface BulkSummary extends ParentRef {
  kind: 'bulk';
  count: number;
  counts: BulkCounts;
  status: string;
  created: string | null;
  prompt: string;
  resolution: string;
  cover_request_id: string | null;
}
export interface BulkRecord extends ParentRef {
  id: string;
  kind: 'bulk';
  status: string;
  created?: string;
  members: string[];
  snapshot?: CompositionRecord;
  submitted_prompt?: string;
  deleted_at?: string;
  projection?: Pick<BulkSummary, 'counts' | 'status' | 'cover_request_id'>;
}
export interface ImageBytes {
  mime: string;
  data: Uint8Array;
}
export interface Dimensions {
  width: number;
  height: number;
}
export interface NativeFile {
  file_id?: string;
  download_url?: string;
  mime_type?: string;
  file_name?: string;
}
