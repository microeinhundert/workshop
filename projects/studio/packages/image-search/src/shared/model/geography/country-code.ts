import { Schema } from 'effect';

/**
 * The countries whose boundaries the package bundles, by their ISO 3166-1 alpha-2 code, listed in the order a point is
 * tried against them. The boundary table is checked against this list by its type, so a code without a boundary, and a
 * boundary without a code, do not compile.
 */
export const CountryCodeSchema = Schema.Literals(['LU', 'CH', 'AT', 'NL', 'BE', 'SI', 'SK', 'HU', 'CZ', 'DK', 'PL', 'DE', 'FR', 'ES', 'PT', 'IT', 'HR', 'GR', 'GB', 'IE']);

/**
 * A country with a bundled boundary, as {@link CountryCodeSchema} decodes it.
 */
export type CountryCode = typeof CountryCodeSchema.Type;
