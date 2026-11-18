import type { StoredAsset } from '@/shared/model/ports';
import type { ImageReference } from '@/shared/model/schemas';
import type { BulkCounts, PromptDetails } from '@/shared/model/view-models';

export interface GenerationCard {
  readonly count?: number;
  readonly counts?: BulkCounts;
  readonly cover_request_id?: null | string;
  readonly created?: null | string;
  readonly draft_id?: string;
  readonly image_url?: string;
  readonly kind?: string;
  readonly prompt?: null | string;
  readonly request_id: string;
  readonly resolution?: string;
  readonly status: string;
  readonly view_url?: string;
}

export interface GroupItem extends GenerationCard {
  readonly download_url?: string;
  readonly draft_id: string;
  readonly error: null | string;
  readonly index: number;
}

export interface ResultData {
  readonly available: boolean;
  readonly download_url?: string;
  readonly fetch_url: null | string;
  readonly mime: string;
  readonly size_bytes: number;
  readonly view_url?: string;
}

export interface TransportImage extends ImageReference {
  readonly asset?: StoredAsset;
  readonly data?: string;
}

/**
 * Internal transport DTO: bytes/resources are encoded only by the inbound presenter.
 */
export interface StudioData {
  readonly bytes?: Uint8Array;
  readonly connected?: boolean;
  readonly data?: string;
  readonly deleted?: boolean;
  readonly draft_id?: null | string;
  readonly drafts?: readonly unknown[];
  readonly gallery_url?: string;
  readonly generations?: readonly GenerationCard[];
  readonly id?: string;
  readonly images?: Record<string, TransportImage>;
  readonly items?: readonly GroupItem[];
  readonly kind?: string;
  readonly polling_url?: string;
  readonly prompt_details?: PromptDetails;
  readonly request_id?: string;
  readonly result?: ResultData;
  readonly setup_url?: string;
  readonly status?: string;
  readonly submitted_prompt?: string;
  readonly view_url?: string;
}
