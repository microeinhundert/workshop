import { Data, Option, Result, Schema } from 'effect';

import { type Converted, draftFromLegacy, generationFromLegacy, groupFromLegacy } from '#src/app/r2-copy/model/legacy-record-conversion.ts';
import { LegacyCredentialSchema, LegacyDraftSchema, LegacyGenerationSchema, LegacyGroupSchema } from '#src/app/r2-copy/model/legacy-records.ts';
import { type R2RecordKey, R2RecordKeySchema } from '#src/app/r2-copy/model/r2-record-keys.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { type Dimensions, DimensionsSchema } from '#src/shared/model/images.ts';

/**
 * A record of the R2 layout converted to today's shape, with the user it belongs to: a draft, a generation or group
 * record, a sealed BFL key or the cached dimensions of a preview version. A plain tagged value, not a Schema union: a
 * Schema constructor would rebuild a generation tombstone as the group class its fields also satisfy.
 */
export type CopiedRecord = Data.TaggedEnum<{
  readonly Credential: typeof LegacyCredentialSchema.Type & {
    readonly userId: string;
  };
  readonly Draft: {
    readonly composition: Composition;
    readonly userId: string;
  };
  readonly Job: {
    readonly record: GenerationRecord;
    readonly userId: string;
  };
  readonly PreviewDimensions: GenerationRef & {
    readonly dimensions: Dimensions;
    readonly userId: string;
    readonly version: string;
  };
}>;

/**
 * Constructors and matchers of {@link CopiedRecord}.
 */
export const COPIED_RECORD = Data.taggedEnum<CopiedRecord>();

/**
 * What copying one R2 record yields: its bucket key, the converted record unless it could not be converted, and
 * what the copy report says about it, each as one sentence.
 */
export interface RecordCopy {
  readonly copied: Option.Option<CopiedRecord>;
  readonly issues: readonly string[];
  readonly key: string;
}

/**
 * Decodes a draft of the R2 layout.
 */
const decodeDraft = Schema.decodeUnknownResult(LegacyDraftSchema);

/**
 * Decodes a bulk group of the R2 layout.
 */
const decodeGroup = Schema.decodeUnknownResult(LegacyGroupSchema);

/**
 * Decodes an individual generation of the R2 layout.
 */
const decodeGeneration = Schema.decodeUnknownResult(LegacyGenerationSchema);

/**
 * Decodes a sealed BFL key of the R2 layout.
 */
const decodeCredential = Schema.decodeUnknownResult(LegacyCredentialSchema);

/**
 * Decodes the cached dimensions of a preview version.
 */
const decodeDimensions = Schema.decodeUnknownResult(DimensionsSchema);

/**
 * Decodes the generation a preview key names.
 */
const decodePreviewRef = Schema.decodeUnknownResult(GenerationRefSchema);

/**
 * Parses the text of an R2 record as JSON.
 */
const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Json));

/**
 * A converted record or the reason it could not be converted, with what its conversion could not carry over.
 */
type Conversion = Result.Result<
  {
    readonly copied: CopiedRecord;
    readonly issues: readonly string[];
  },
  string
>;

/**
 * A record converted without loss.
 */
const lossless = (copied: CopiedRecord): Conversion => {
  return Result.succeed({
    copied,
    issues: [],
  });
};

/**
 * Converts a draft record.
 */
const draftCopy = (userId: string, json: Schema.Json): Conversion => {
  return Result.match(decodeDraft(json), {
    onFailure: (error) => {
      return Result.fail(`It is not a draft record of the R2 layout: ${error.message}`);
    },
    onSuccess: (draft) => {
      const { issues, value } = draftFromLegacy(draft);

      return Result.succeed({
        copied: COPIED_RECORD.Draft({
          composition: value,
          userId,
        }),
        issues,
      });
    },
  });
};

/**
 * Converts an individual generation record, or names why neither it nor the bulk group decode failed on.
 */
const generationConversion = (json: Schema.Json, groupError: Schema.SchemaError): Result.Result<Converted<GenerationRecord>, string> => {
  return Result.mapBoth(decodeGeneration(json), {
    onFailure: (generationError) => {
      return `It is neither a generation nor a bulk group record of the R2 layout: as a generation, ${generationError.message}; as a bulk group, ${groupError.message}`;
    },
    onSuccess: generationFromLegacy,
  });
};

/**
 * Converts a generation or bulk group record; a record with the group's `kind` is never read as a generation.
 */
const jobCopy = (userId: string, json: Schema.Json): Conversion => {
  const converted = Result.match(decodeGroup(json), {
    onFailure: (groupError) => {
      return generationConversion(json, groupError);
    },
    onSuccess: (group) => {
      return Result.succeed(groupFromLegacy(group));
    },
  });

  return Result.map(converted, ({ issues, value }) => {
    return {
      copied: COPIED_RECORD.Job({
        record: value,
        userId,
      }),
      issues,
    };
  });
};

/**
 * Converts a sealed BFL key record.
 */
const credentialCopy = (userId: string, json: Schema.Json): Conversion => {
  return Result.match(decodeCredential(json), {
    onFailure: (error) => {
      return Result.fail(`It is not a sealed BFL key record of the R2 layout: ${error.message}`);
    },
    onSuccess: (credential) => {
      return lossless(
        COPIED_RECORD.Credential({
          ...credential,
          userId,
        }),
      );
    },
  });
};

/**
 * Converts the cached dimensions of a preview version, which its key addresses.
 */
const previewDimensionsCopy = (key: typeof R2RecordKeySchema.cases.PreviewDimensions.Type, json: Schema.Json): Conversion => {
  const decoded = Result.all({
    dimensions: decodeDimensions(json),
    ref: decodePreviewRef(key),
  });

  return Result.match(decoded, {
    onFailure: (error) => {
      return Result.fail(`It is not the dimensions record of a preview of the R2 layout: ${error.message}`);
    },
    onSuccess: ({ dimensions, ref }) => {
      return lossless(
        COPIED_RECORD.PreviewDimensions({
          ...ref,
          dimensions,
          userId: key.userId,
          version: key.version,
        }),
      );
    },
  });
};

/**
 * Converts the JSON of one R2 record, as its key names it, into today's shape.
 */
const conversionOf = (recordKey: R2RecordKey, json: Schema.Json): Conversion => {
  return R2RecordKeySchema.match(recordKey, {
    Credential: ({ userId }) => {
      return credentialCopy(userId, json);
    },
    Draft: ({ userId }) => {
      return draftCopy(userId, json);
    },
    Job: ({ userId }) => {
      return jobCopy(userId, json);
    },
    PreviewDimensions: (previewKey) => {
      return previewDimensionsCopy(previewKey, json);
    },
  });
};

/**
 * Parses the text of one R2 record and converts it, as its key names it, into today's shape.
 */
const contentConversion = (recordKey: R2RecordKey, content: string): Conversion => {
  return Result.match(decodeJson(content), {
    onFailure: (error) => {
      return Result.fail(`Its content is not JSON: ${error.message}`);
    },
    onSuccess: (json) => {
      return conversionOf(recordKey, json);
    },
  });
};

/**
 * Copies the text of the R2 record at a bucket key: it converts into today's shape with what the conversion could not
 * carry over, or it is reported as unconvertible with the reason.
 */
export const recordCopyOf = (key: string, recordKey: R2RecordKey, content: string): RecordCopy => {
  return Result.match(contentConversion(recordKey, content), {
    onFailure: (reason) => {
      return {
        copied: Option.none(),
        issues: [reason],
        key,
      };
    },
    onSuccess: ({ copied, issues }) => {
      return {
        copied: Option.some(copied),
        issues,
        key,
      };
    },
  });
};
