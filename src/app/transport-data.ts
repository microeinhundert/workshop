import type { StoredAsset } from '@/shared/model/ports';
import type { BulkCounts, PromptDetails, ImageReference } from '@/shared/model/types';
export interface GenerationCard {
  request_id: string;
  draft_id?: string;
  status: string;
  kind?: string;
  created?: string | null;
  prompt?: string | null;
  resolution?: string;
  count?: number;
  counts?: BulkCounts;
  cover_request_id?: string | null;
  view_url?: string;
  image_url?: string;
}
export interface GroupItem extends GenerationCard {
  index: number;
  draft_id: string;
  error: string | null;
  download_url?: string;
}
export interface ResultData {
  available: boolean;
  mime: string;
  size_bytes: number;
  fetch_url: string | null;
  view_url?: string;
  download_url?: string;
}
export interface TransportImage extends ImageReference {
  asset?: StoredAsset;
  data?: string;
}
/** Internal transport DTO: bytes/resources are encoded only by the inbound presenter. */
export interface StudioData {
  id?: string;
  draft_id?: string | null;
  request_id?: string;
  status?: string;
  kind?: string;
  deleted?: boolean;
  setup_url?: string;
  gallery_url?: string;
  connected?: boolean;
  drafts?: unknown[];
  generations?: GenerationCard[];
  items?: GroupItem[];
  result?: ResultData;
  images?: Record<string, TransportImage>;
  bytes?: Uint8Array;
  data?: string;
  submitted_prompt?: string;
  polling_url?: string;
  view_url?: string;
  prompt_details?: PromptDetails;
}
