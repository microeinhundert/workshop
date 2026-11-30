import type { CountryBoundary } from '#src/shared/model/geography/country-boundary.ts';

/**
 * Simplified boundaries of central Europe's countries, each ring as flat longitude and latitude pairs. They are coarse
 * on purpose (a few dozen vertices a country): good enough to name the country of a photograph's camera, not to survey
 * a border. A country that borders others comes after the smaller neighbours it overlaps along a border, since a point
 * belongs to the first boundary that holds it. Germany comes last: it overlaps every neighbour here a little.
 */
export const CENTRAL_EUROPE_BOUNDARIES: readonly CountryBoundary[] = [
  {
    alpha2: 'LU',
    alpha3: 'LUX',
    name: 'Luxembourg',
    rings: [[5.73, 49.5, 6.35, 49.45, 6.53, 49.85, 6.1, 50.18, 5.8, 49.85]],
  },
  {
    alpha2: 'CH',
    alpha3: 'CHE',
    name: 'Switzerland',
    rings: [[6, 46.2, 7, 47.4, 7.55, 47.6, 9.6, 47.55, 9.55, 47.05, 10.5, 46.85, 10.4, 46.5, 9.3, 46.5, 8.4, 46.45, 7, 45.9]],
  },
  {
    alpha2: 'AT',
    alpha3: 'AUT',
    name: 'Austria',
    rings: [[9.6, 47.5, 10.5, 47.55, 12, 47.6, 13, 47.55, 13.8, 48.75, 14.7, 48.6, 16.9, 48.6, 17.1, 48, 16.5, 47.7, 16.1, 46.9, 15, 46.6, 13.7, 46.5, 12.2, 47.05, 10.5, 46.85, 9.55, 47.05]],
  },
  {
    alpha2: 'NL',
    alpha3: 'NLD',
    name: 'Netherlands',
    rings: [[3.4, 51.4, 5.7, 50.8, 6, 51.8, 7, 52.2, 7.2, 53.3, 6.5, 53.6, 5, 53.4, 4.7, 52.9, 4.5, 52.3, 3.7, 51.7]],
  },
  {
    alpha2: 'BE',
    alpha3: 'BEL',
    name: 'Belgium',
    rings: [[2.55, 51.1, 3.4, 51.4, 5, 51.45, 5.7, 50.8, 6.2, 50, 5.8, 49.55, 4.8, 49.95, 4.2, 49.95, 2.55, 50.8]],
  },
  {
    alpha2: 'SI',
    alpha3: 'SVN',
    name: 'Slovenia',
    rings: [[13.4, 45.6, 13.7, 46.5, 15, 46.6, 16.1, 46.5, 16.6, 46.4, 15.7, 45.8, 14.6, 45.4, 13.8, 45.45]],
  },
  {
    alpha2: 'SK',
    alpha3: 'SVK',
    name: 'Slovakia',
    rings: [[16.9, 48, 17.1, 48.85, 18.8, 49.5, 22.6, 49.1, 22.5, 48.4, 21.7, 48.35, 20.2, 48.2, 18.8, 47.9, 17.7, 47.75]],
  },
  {
    alpha2: 'HU',
    alpha3: 'HUN',
    name: 'Hungary',
    rings: [[16.1, 46.9, 16.5, 47.7, 17.7, 47.75, 18.8, 47.9, 20.2, 48.2, 21.7, 48.35, 22.9, 48.35, 22.1, 47.7, 21.1, 46.3, 20.2, 46.1, 18.8, 45.9, 17, 45.95, 16.1, 46.5]],
  },
  {
    alpha2: 'CZ',
    alpha3: 'CZE',
    name: 'Czechia',
    rings: [[12.2, 50.3, 14.3, 50.9, 15, 51, 16.4, 50.7, 18.8, 49.5, 17.2, 48.8, 16.9, 48.6, 14.7, 48.6, 13.8, 48.75, 12.5, 49.7]],
  },
  {
    alpha2: 'DK',
    alpha3: 'DNK',
    name: 'Denmark',
    rings: [[8.1, 54.95, 9.85, 54.85, 11, 54.7, 12.6, 54.95, 12.7, 56.1, 10.9, 57.75, 8.1, 57.1]],
  },
  {
    alpha2: 'PL',
    alpha3: 'POL',
    name: 'Poland',
    rings: [[14.2, 53.95, 18.6, 54.7, 19.6, 54.45, 23.5, 54.2, 23.5, 52.5, 24.1, 50.8, 23, 49.9, 22.6, 49.1, 18.8, 49.5, 16.4, 50.7, 15, 51, 14.6, 52.5, 14.4, 53.3]],
  },
  {
    alpha2: 'DE',
    alpha3: 'DEU',
    name: 'Germany',
    rings: [
      [
        5.9, 50.8, 6.1, 51.9, 7, 52.2, 7.2, 53.3, 8, 53.6, 8.7, 54, 8.6, 55.05, 9.9, 54.85, 10.9, 54.5, 12, 54.25, 13.4, 54.7, 14.2, 53.9, 14.4, 53.3, 14.6, 52.5, 15, 51, 14.3, 50.9, 13, 50.5, 12.2, 50.3, 12.5, 49.7, 13.8, 48.75, 13, 47.55, 10.4, 47.5, 9.6,
        47.55, 7.55, 47.55, 7.6, 48, 7.7, 48.6, 8.2, 49, 6.4, 49.45, 6.1, 50.2,
      ],
      [6.5, 53.5, 8, 53.6, 8, 53.85, 6.5, 53.75],
      [8.2, 54.3, 8.7, 54.4, 8.7, 55.05, 8.25, 55.05],
    ],
  },
];
