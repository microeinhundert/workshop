import { Array, Function, Match, Schema } from 'effect';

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
const obligationsOf: (kind: LicenceKind) => LicenceObligations = Match.type<LicenceKind>().pipe(
  Match.whenOr('cc0', 'public-domain', Function.constant(NO_OBLIGATIONS)),
  Match.whenOr('cc-by', 'cc-by-nd', Function.constant(CREDIT_ONLY)),
  Match.whenOr('cc-by-nc', 'cc-by-nc-nd', Function.constant(CREDIT_NONCOMMERCIAL)),
  Match.when(
    'cc-by-sa',
    Function.constant<LicenceObligations>({
      ...CREDIT_ONLY,
      shareAlike: true,
    }),
  ),
  Match.whenOr(
    'cc-by-nc-sa',
    'unknown',
    Function.constant<LicenceObligations>({
      ...CREDIT_NONCOMMERCIAL,
      shareAlike: true,
    }),
  ),
  Match.exhaustive,
);

/**
 * What a licence of this kind asks of its user.
 */
export const licenceObligations = (kind: LicenceKind): LicenceObligations => {
  return obligationsOf(kind);
};

/**
 * The kinds each mode accepts. No-derivatives and unknown licences never pass, since the finder's photographs are
 * adapted into compositions.
 */
const allowedKinds: (mode: LicenceMode) => readonly LicenceKind[] = Match.type<LicenceMode>().pipe(
  Match.when('commercial', Function.constant<readonly LicenceKind[]>(['cc0', 'public-domain', 'cc-by', 'cc-by-sa'])),
  Match.when('noncommercial', Function.constant<readonly LicenceKind[]>(['cc0', 'public-domain', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'])),
  Match.exhaustive,
);

/**
 * Whether a licence of this kind permits the use the mode names.
 */
export const isLicenceAllowed = (kind: LicenceKind, mode: LicenceMode): boolean => {
  return Array.contains(allowedKinds(mode), kind);
};
