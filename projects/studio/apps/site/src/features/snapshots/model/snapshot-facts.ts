import { LookupTable } from '@microeinhundert/effect-kit';
import {
  type AuthenticityStatus,
  CaptureDateEvidence,
  type CaptureDatePrecision,
  type LicenceKind,
  licenceObligations,
  type Originated,
  originsOf,
  type PixelSizeSchema,
  type SettingStatus,
  type SnapshotId,
  type SnapshotLicenceSchema,
  type SnapshotProviderName,
  type SnapshotSetting,
} from '@microeinhundert/studio-image-search';
import { Array, DateTime, Function, Match, Number, Option } from 'effect';

/**
 * The name each provider is shown under.
 */
const PROVIDER_NAMES = LookupTable.make<SnapshotProviderName, string>({
  commons: 'Wikimedia Commons',
  flickr: 'Flickr',
  openverse: 'Openverse',
});

/**
 * Pixels in a megapixel.
 */
const PIXELS_PER_MEGAPIXEL = 1_000_000;

/**
 * The name a snapshot's provider is shown under, as its source.
 */
export const sourceLabel = (provider: SnapshotProviderName) => {
  return PROVIDER_NAMES.get(provider);
};

/**
 * An original's size in pixels and in megapixels, to one decimal.
 */
export const resolutionLabel = (size: typeof PixelSizeSchema.Type) => {
  const megapixels = Number.round((size.width * size.height) / PIXELS_PER_MEGAPIXEL, 1);

  return `${size.width} × ${size.height} · ${megapixels} MP`;
};

/**
 * The name each kind of licence is shown under when the provider states no name of its own.
 */
const LICENCE_NAMES = LookupTable.make<LicenceKind, string>({
  cc0: 'CC0',
  'cc-by': 'CC BY',
  'cc-by-nc': 'CC BY-NC',
  'cc-by-nc-nd': 'CC BY-NC-ND',
  'cc-by-nc-sa': 'CC BY-NC-SA',
  'cc-by-nd': 'CC BY-ND',
  'cc-by-sa': 'CC BY-SA',
  'public-domain': 'Public domain',
  unknown: 'Unknown licence',
});

/**
 * A snapshot's licence as its tile reads it: the provider's name for it, or the name of its kind.
 */
export const licenceLabel = (licence: typeof SnapshotLicenceSchema.Type) => {
  return Option.getOrElse(Option.fromUndefinedOr(licence.name), () => {
    return LICENCE_NAMES.get(licence.kind);
  });
};

/**
 * What a licence asks of whoever reuses the photograph, as one line: credit, share-alike and noncommercial use, or
 * that it asks nothing.
 */
export const obligationsLabel = (kind: LicenceKind) => {
  const obligations = licenceObligations(kind);

  const asked = Array.getSomes([
    Option.liftPredicate('Credit the creator', Function.constant(obligations.attribution)),
    Option.liftPredicate('Share alike', Function.constant(obligations.shareAlike)),
    Option.liftPredicate('Noncommercial use only', Function.constant(obligations.noncommercial)),
  ]);

  if (Array.isReadonlyArrayEmpty(asked)) {
    return 'No conditions';
  }

  return Array.join(asked, ' · ');
};

/**
 * How each authenticity status reads; a creator's statement is never a verified camera original.
 */
const AUTHENTICITY_LABELS = LookupTable.make<AuthenticityStatus, string>({
  'ai-generated': 'AI-generated',
  'creator-declared-sooc': 'Creator-declared SOOC',
  edited: 'Edited',
  'heavily-processed': 'Heavily processed',
  'no-guarantee': 'No authenticity guarantee',
  stylized: 'Stylized',
  unknown: 'Authenticity unknown',
});

/**
 * A snapshot's authenticity status as its tile reads it.
 */
export const authenticityLabel = (status: AuthenticityStatus) => {
  return AUTHENTICITY_LABELS.get(status);
};

/**
 * How each setting status reads.
 */
const SETTING_LABELS = LookupTable.make<SettingStatus, string>({
  indoor: 'Indoors',
  outdoor: 'Outdoors',
  unknown: 'Setting unknown',
});

/**
 * A snapshot's setting with the first category that evidences it, as its tile reads it; none while the categories say
 * nothing of it.
 */
export const settingLabel = (setting: SnapshotSetting): Option.Option<string> => {
  return Match.value(setting.status).pipe(
    Match.when('unknown', Function.constant(Option.none())),
    Match.orElse((status) => {
      return Option.some(Array.join([SETTING_LABELS.get(status), ...Array.take(setting.reasons, 1)], ' · '));
    }),
  );
};

/**
 * A link to the photograph's page at one origin: the id of the origin, its address and what the link says.
 */
export interface SourceLink {
  readonly href: string;
  readonly id: SnapshotId;
  readonly label: string;
}

/**
 * The links to the photograph's page at each origin known for it, the provider that lists it first leading.
 */
export const sourceLinksOf = (snapshot: Originated): readonly SourceLink[] => {
  return Array.map(originsOf(snapshot), (origin) => {
    return {
      href: origin.sourceUrl,
      id: origin.id,
      label: `View on ${sourceLabel(origin.provider)}`,
    };
  });
};
