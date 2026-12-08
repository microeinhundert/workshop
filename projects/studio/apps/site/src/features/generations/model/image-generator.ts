import { Context, type Duration, type Redacted } from 'effect';

import type { FluxBoundingBox } from '#src/features/drafts/model/flux-bounding-boxes.ts';
import type { Resolution } from '#src/features/drafts/model/resolution.ts';
import type { BflPollingUrl, ProviderObservation, ProviderSubmission } from '#src/features/generations/model/provider-outcome.ts';
import type { ImageBytes, ImageReference } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';

/**
 * The reference images of a submission by role, each with its stored asset handle to upload.
 */
export type GenerationImages = {
  readonly [Key in string]: ImageReference & {
    readonly asset: StoredAsset;
  };
};

/**
 * The prompt, the layout boxes it cites, reference images and resolution of one BFL submission. The images are live
 * asset handles, so this shape has no Schema.
 */
export interface SubmissionInput {
  readonly boundingBoxes: readonly FluxBoundingBox[];
  readonly images: GenerationImages;
  readonly prompt: string;
  readonly resolution: Resolution;
}

/**
 * Port to the image provider: submits a generation, polls its status and downloads the finished image.
 */
export interface ImageGenerator {
  readonly download: (url: string | undefined, age: Duration.Duration) => Operation<ImageBytes>;
  readonly poll: (url: BflPollingUrl, key: Redacted.Redacted, timeout?: Duration.Duration) => Operation<ProviderObservation>;
  readonly submit: (input: SubmissionInput, key: Redacted.Redacted) => Operation<ProviderSubmission>;
}

/**
 * The image provider service the generation use cases depend on.
 */
export class Generator extends Context.Service<Generator, ImageGenerator>()('@microeinhundert/studio-site/features/generations/model/image-generator/Generator') {}
