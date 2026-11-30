import { Schema } from 'effect';

/**
 * The countries whose boundaries the package bundles, by their ISO 3166-1 alpha-2 code. The boundary table is checked
 * against this list by its type, so a code without a boundary, and a boundary without a code, do not compile.
 */
export const CountryCodeSchema = Schema.Literals(['AT', 'BE', 'CH', 'CZ', 'DE', 'DK', 'ES', 'FR', 'GB', 'GR', 'HR', 'HU', 'IE', 'IT', 'LU', 'NL', 'PL', 'PT', 'SI', 'SK']);

/**
 * A country with a bundled boundary, as {@link CountryCodeSchema} decodes it.
 */
export type CountryCode = typeof CountryCodeSchema.Type;
