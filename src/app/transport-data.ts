import type { StoredAsset } from '@/shared/model/ports';
import type { BulkCounts, ImageReference, PromptDetails } from '@/shared/model/types';

export interface GenerationCard {
  count?: number;
  counts?: BulkCounts;
  cover_request_id?: string | null;
  created?: string | null;
  draft_id?: string;
  image_url?: string;
  kind?: string;
  prompt?: string | null;
  request_id: string;
  resolution?: string;
  status: string;
  view_url?: string;
}

export interface GroupItem extends GenerationCard {
  download_url?: string;
  draft_id: string;
  error: string | null;
  index: number;
}

export interface ResultData {
  available: boolean;
  download_url?: string;
  fetch_url: string | null;
  mime: string;
  size_bytes: number;
  view_url?: string;
}

export interface TransportImage extends ImageReference {
  asset?: StoredAsset;
  data?: string;
}

/** Internal transport DTO: bytes/resources are encoded only by the inbound presenter. */
export interface StudioData {
  bytes?: Uint8Array;
  connected?: boolean;
  data?: string;
  deleted?: boolean;
  draft_id?: string | null;
  drafts?: unknown[];
  gallery_url?: string;
  generations?: GenerationCard[];
  id?: string;
  images?: Record<string, TransportImage>;
  items?: GroupItem[];
  kind?: string;
  polling_url?: string;
  prompt_details?: PromptDetails;
  request_id?: string;
  result?: ResultData;
  setup_url?: string;
  status?: string;
  submitted_prompt?: string;
  view_url?: string;
}
