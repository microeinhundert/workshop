import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Schema } from 'effect';

/**
 * The licence a photograph is under, by kind: public dedications, the Creative Commons licences by their conditions,
 * or `unknown` when the provider states none, states two that disagree, or names one the finder cannot classify.
 */
export const LicenceKindSchema = Schema.Literals(['cc0', 'public-domain', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa', 'cc-by-nd', 'cc-by-nc-nd', 'unknown']);

/**
 * The kind of a licence, as {@link LicenceKindSchema} decodes it.
 */
export type LicenceKind = typeof LicenceKindSchema.Type;

/**
 * What the photograph is used for: a commercial use, or a noncommercial one that also accepts the noncommercial
 * licences.
 */
export const LicenceModeSchema = Schema.Literals(['commercial', 'noncommercial']);

/**
 * What the photograph is used for, as {@link LicenceModeSchema} decodes it.
 */
export type LicenceMode = typeof LicenceModeSchema.Type;

/**
 * What a licence asks of its user: to credit the creator, to stay off commercial use, to share adaptations alike.
 */
const LicenceObligationsSchema = Schema.Struct({
  attribution: Schema.Boolean,
  noncommercial: Schema.Boolean,
  shareAlike: Schema.Boolean,
});

/**
 * What a licence asks of its user, as {@link LicenceObligationsSchema} decodes it.
 */
type LicenceObligations = typeof LicenceObligationsSchema.Type;

/**
 * The obligations of a licence that asks nothing.
 */
const NO_OBLIGATIONS: LicenceObligations = {
  attribution: false,
  noncommercial: false,
  shareAlike: false,
};

/**
 * The obligations of a licence that asks for credit only.
 */
const CREDIT_ONLY: LicenceObligations = {
  ...NO_OBLIGATIONS,
  attribution: true,
};

/**
 * The obligations of a licence that asks for credit and noncommercial use.
 */
const CREDIT_NONCOMMERCIAL: LicenceObligations = {
  ...CREDIT_ONLY,
  noncommercial: true,
};

/**
 * The obligations of each kind. An unknown licence is held to every obligation, so nothing is assumed free.
 */
const OBLIGATIONS = LookupTable.make<LicenceKind, LicenceObligations>({
  cc0: NO_OBLIGATIONS,
  'cc-by': CREDIT_ONLY,
  'cc-by-nc': CREDIT_NONCOMMERCIAL,
  'cc-by-nc-nd': CREDIT_NONCOMMERCIAL,
  'cc-by-nc-sa': {
    ...CREDIT_NONCOMMERCIAL,
    shareAlike: true,
  },
  'cc-by-nd': CREDIT_ONLY,
  'cc-by-sa': {
    ...CREDIT_ONLY,
    shareAlike: true,
  },
  'public-domain': NO_OBLIGATIONS,
  unknown: {
    ...CREDIT_NONCOMMERCIAL,
    shareAlike: true,
  },
});

/**
 * What a licence of this kind asks of its user.
 */
export const licenceObligations = (kind: LicenceKind): LicenceObligations => {
  return OBLIGATIONS.get(kind);
};

/**
 * The kinds each mode accepts. No-derivatives and unknown licences never pass, since the finder's photographs are
 * adapted into compositions.
 */
const ALLOWED_KINDS = LookupTable.make<LicenceMode, readonly LicenceKind[]>({
  commercial: ['cc0', 'public-domain', 'cc-by', 'cc-by-sa'],
  noncommercial: ['cc0', 'public-domain', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'],
});

/**
 * Whether a licence of this kind permits the use the mode names.
 */
export const isLicenceAllowed = (kind: LicenceKind, mode: LicenceMode): boolean => {
  return Array.contains(ALLOWED_KINDS.get(mode), kind);
};

/**
 * A licence the finder can classify: its kind, and the name it is shown under before its version.
 */
export interface KnownLicence {
  readonly kind: LicenceKind;
  readonly name: string;
}

/**
 * The condition codes of the Creative Commons licences.
 */
type ConditionCode = 'by' | 'by-nc' | 'by-nc-nd' | 'by-nc-sa' | 'by-nd' | 'by-sa';

/**
 * What a Creative Commons condition code (`by-nc-sa`, as the licence's terms address and the providers write it)
 * stands for. A provider adds the codes it writes the two public dedications with.
 */
export const CREATIVE_COMMONS_LICENCES: {
  readonly [Code in ConditionCode]: KnownLicence;
} = {
  by: {
    kind: 'cc-by',
    name: 'CC BY',
  },
  'by-nc': {
    kind: 'cc-by-nc',
    name: 'CC BY-NC',
  },
  'by-nc-nd': {
    kind: 'cc-by-nc-nd',
    name: 'CC BY-NC-ND',
  },
  'by-nc-sa': {
    kind: 'cc-by-nc-sa',
    name: 'CC BY-NC-SA',
  },
  'by-nd': {
    kind: 'cc-by-nd',
    name: 'CC BY-ND',
  },
  'by-sa': {
    kind: 'cc-by-sa',
    name: 'CC BY-SA',
  },
};

/**
 * The public dedication CC0, under the name it is shown.
 */
export const CC0_LICENCE: KnownLicence = {
  kind: 'cc0',
  name: 'CC0',
};

/**
 * The Public Domain Mark, under the name it is shown.
 */
export const PUBLIC_DOMAIN_MARK: KnownLicence = {
  kind: 'public-domain',
  name: 'Public Domain Mark',
};
