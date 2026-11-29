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
 * What the photograph is used for: a commercial use, or a noncommercial one that also accepts the noncommercial licences.
 */
export const LicenceModeSchema = Schema.Literals(['commercial', 'noncommercial']);

/**
 * What the photograph is used for, as {@link LicenceModeSchema} decodes it.
 */
export type LicenceMode = typeof LicenceModeSchema.Type;

/**
 * What a licence asks of its user: to credit the creator, to stay off commercial use, to share adaptations alike.
 */
export const LicenceObligationsSchema = Schema.Struct({
  attribution: Schema.Boolean,
  noncommercial: Schema.Boolean,
  shareAlike: Schema.Boolean,
});

/**
 * What a licence asks of its user, as {@link LicenceObligationsSchema} decodes it.
 */
export type LicenceObligations = typeof LicenceObligationsSchema.Type;

/**
 * The obligations of each kind. An unknown licence is held to every obligation, so nothing is assumed free.
 */
const OBLIGATIONS: Record<LicenceKind, LicenceObligations> = {
  cc0: {
    attribution: false,
    noncommercial: false,
    shareAlike: false,
  },
  'cc-by': {
    attribution: true,
    noncommercial: false,
    shareAlike: false,
  },
  'cc-by-nc': {
    attribution: true,
    noncommercial: true,
    shareAlike: false,
  },
  'cc-by-nc-nd': {
    attribution: true,
    noncommercial: true,
    shareAlike: false,
  },
  'cc-by-nc-sa': {
    attribution: true,
    noncommercial: true,
    shareAlike: true,
  },
  'cc-by-nd': {
    attribution: true,
    noncommercial: false,
    shareAlike: false,
  },
  'cc-by-sa': {
    attribution: true,
    noncommercial: false,
    shareAlike: true,
  },
  'public-domain': {
    attribution: false,
    noncommercial: false,
    shareAlike: false,
  },
  unknown: {
    attribution: true,
    noncommercial: true,
    shareAlike: true,
  },
};

/**
 * What a licence of this kind asks of its user.
 */
export const licenceObligations = (kind: LicenceKind): LicenceObligations => {
  return OBLIGATIONS[kind];
};

/**
 * The kinds each mode accepts. No-derivatives and unknown licences never pass, since the finder's photographs are
 * adapted into compositions.
 */
const ALLOWED: Record<LicenceMode, readonly LicenceKind[]> = {
  commercial: ['cc0', 'public-domain', 'cc-by', 'cc-by-sa'],
  noncommercial: ['cc0', 'public-domain', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'],
};

/**
 * Whether a licence of this kind permits the use the mode names.
 */
export const isLicenceAllowed = (kind: LicenceKind, mode: LicenceMode): boolean => {
  return Array.contains(ALLOWED[mode], kind);
};
