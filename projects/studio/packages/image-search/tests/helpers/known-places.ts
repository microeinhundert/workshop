import type { CountryCode } from '#src/shared/model/geography/country-code.ts';

/**
 * A well-known place, its latitude and longitude and the country it lies in.
 */
export interface KnownPlace {
  readonly country: CountryCode;
  readonly lat: number;
  readonly lon: number;
  readonly name: string;
}

/**
 * Well-known places across the bundled countries, islands and separated territories included, with the country each
 * lies in.
 */
export const KNOWN_PLACES: readonly KnownPlace[] = [
  {
    country: 'DE',
    lat: 50,
    lon: 8.27,
    name: 'Mainz',
  },
  {
    country: 'DE',
    lat: 50.08,
    lon: 8.24,
    name: 'Wiesbaden',
  },
  {
    country: 'DE',
    lat: 52.52,
    lon: 13.4,
    name: 'Berlin',
  },
  {
    country: 'DE',
    lat: 53.55,
    lon: 9.99,
    name: 'Hamburg',
  },
  {
    country: 'DE',
    lat: 48.14,
    lon: 11.58,
    name: 'Munich',
  },
  {
    country: 'DE',
    lat: 54.9,
    lon: 8.3,
    name: 'Sylt',
  },
  {
    country: 'ES',
    lat: 39.57,
    lon: 2.65,
    name: 'Palma de Mallorca',
  },
  {
    country: 'ES',
    lat: 41.39,
    lon: 2.17,
    name: 'Barcelona',
  },
  {
    country: 'ES',
    lat: 40.42,
    lon: -3.7,
    name: 'Madrid',
  },
  {
    country: 'ES',
    lat: 28.46,
    lon: -16.25,
    name: 'Santa Cruz de Tenerife',
  },
  {
    country: 'ES',
    lat: 28.12,
    lon: -15.43,
    name: 'Las Palmas de Gran Canaria',
  },
  {
    country: 'ES',
    lat: 28.96,
    lon: -13.55,
    name: 'Arrecife on Lanzarote',
  },
  {
    country: 'IT',
    lat: 45.88,
    lon: 10.84,
    name: 'Riva del Garda',
  },
  {
    country: 'IT',
    lat: 38.12,
    lon: 13.36,
    name: 'Palermo',
  },
  {
    country: 'IT',
    lat: 39.22,
    lon: 9.12,
    name: 'Cagliari',
  },
  {
    country: 'HR',
    lat: 43.51,
    lon: 16.44,
    name: 'Split',
  },
  {
    country: 'HR',
    lat: 42.65,
    lon: 18.09,
    name: 'Dubrovnik',
  },
  {
    country: 'GR',
    lat: 36.4,
    lon: 25.43,
    name: 'Santorini',
  },
  {
    country: 'GR',
    lat: 35.34,
    lon: 25.13,
    name: 'Heraklion',
  },
  {
    country: 'GR',
    lat: 39.62,
    lon: 19.92,
    name: 'Corfu',
  },
  {
    country: 'GR',
    lat: 37.98,
    lon: 23.73,
    name: 'Athens',
  },
  {
    country: 'PT',
    lat: 37.02,
    lon: -7.93,
    name: 'Faro',
  },
  {
    country: 'PT',
    lat: 38.72,
    lon: -9.14,
    name: 'Lisbon',
  },
  {
    country: 'PT',
    lat: 32.65,
    lon: -16.91,
    name: 'Funchal on Madeira',
  },
  {
    country: 'FR',
    lat: 48.86,
    lon: 2.35,
    name: 'Paris',
  },
  {
    country: 'FR',
    lat: 43.7,
    lon: 7.26,
    name: 'Nice',
  },
  {
    country: 'FR',
    lat: 41.92,
    lon: 8.74,
    name: 'Ajaccio on Corsica',
  },
  {
    country: 'NL',
    lat: 52.37,
    lon: 4.9,
    name: 'Amsterdam',
  },
  {
    country: 'AT',
    lat: 48.21,
    lon: 16.37,
    name: 'Vienna',
  },
  {
    country: 'CH',
    lat: 47.37,
    lon: 8.54,
    name: 'Zurich',
  },
  {
    country: 'CZ',
    lat: 50.08,
    lon: 14.42,
    name: 'Prague',
  },
  {
    country: 'PL',
    lat: 52.23,
    lon: 21.01,
    name: 'Warsaw',
  },
  {
    country: 'GB',
    lat: 51.51,
    lon: -0.13,
    name: 'London',
  },
  {
    country: 'GB',
    lat: 54.6,
    lon: -5.93,
    name: 'Belfast',
  },
  {
    country: 'IE',
    lat: 53.35,
    lon: -6.26,
    name: 'Dublin',
  },
];
