import { Function, Match, Schema } from 'effect';

/**
 * The scenes a search can be narrowed to, as the chips under the search field name them.
 */
export const SceneSchema = Schema.Literals(['everyday-life', 'gastronomy', 'holiday-travel', 'domestic', 'outdoor-leisure', 'transportation', 'accommodation', 'events']);

/**
 * A scene, as {@link SceneSchema} decodes it.
 */
export type Scene = typeof SceneSchema.Type;

/**
 * A scene preset: how its chip reads, and the German and English words a photograph of the scene is described with.
 * The words are a fixed table; no understanding of the text is claimed.
 */
export interface ScenePreset {
  readonly english: readonly string[];
  readonly german: readonly string[];
  readonly label: string;
}

/**
 * The preset of each scene; a scene without one fails to compile.
 */
export const scenePresetOf: (scene: Scene) => ScenePreset = Match.type<Scene>().pipe(
  Match.when(
    'everyday-life',
    Function.constant<ScenePreset>({
      english: ['everyday life', 'daily life', 'street scene', 'pedestrians', 'shopping'],
      german: ['Alltag', 'Alltagsleben', 'Straßenszene', 'Passanten', 'Fußgängerzone', 'Wochenmarkt'],
      label: 'Everyday life',
    }),
  ),
  Match.when(
    'gastronomy',
    Function.constant<ScenePreset>({
      english: ['beer garden', 'café terrace', 'restaurant', 'pub', 'street food', 'bistro'],
      german: ['Biergarten', 'Straßencafé', 'Restaurant', 'Gaststätte', 'Kneipe', 'Imbiss'],
      label: 'Gastronomy',
    }),
  ),
  Match.when(
    'holiday-travel',
    Function.constant<ScenePreset>({
      english: ['holiday', 'vacation', 'travel', 'sightseeing', 'tourists', 'beach'],
      german: ['Urlaub', 'Ferien', 'Reise', 'Sehenswürdigkeit', 'Touristen', 'Strand'],
      label: 'Holiday and travel',
    }),
  ),
  Match.when(
    'domestic',
    Function.constant<ScenePreset>({
      english: ['living room', 'kitchen', 'household', 'at home', 'family'],
      german: ['Wohnzimmer', 'Küche', 'Haushalt', 'Zuhause', 'Familie'],
      label: 'Domestic',
    }),
  ),
  Match.when(
    'outdoor-leisure',
    Function.constant<ScenePreset>({
      english: ['hiking', 'cycling', 'picnic', 'playground', 'outdoor pool', 'park'],
      german: ['Wandern', 'Radfahren', 'Picknick', 'Spielplatz', 'Freibad', 'Park'],
      label: 'Outdoor leisure',
    }),
  ),
  Match.when(
    'transportation',
    Function.constant<ScenePreset>({
      english: ['railway station', 'tram', 'bus', 'commuter train', 'bicycle', 'traffic'],
      german: ['Bahnhof', 'Straßenbahn', 'Bus', 'S-Bahn', 'Fahrrad', 'Verkehr'],
      label: 'Transportation',
    }),
  ),
  Match.when(
    'accommodation',
    Function.constant<ScenePreset>({
      english: ['hotel', 'holiday apartment', 'guesthouse', 'youth hostel', 'campsite', 'hotel room'],
      german: ['Hotel', 'Ferienwohnung', 'Pension', 'Jugendherberge', 'Campingplatz', 'Hotelzimmer'],
      label: 'Accommodation',
    }),
  ),
  Match.when(
    'events',
    Function.constant<ScenePreset>({
      english: ['street festival', 'concert', 'festival', 'Christmas market', 'carnival', 'parade'],
      german: ['Stadtfest', 'Konzert', 'Festival', 'Weihnachtsmarkt', 'Karneval', 'Umzug'],
      label: 'Events',
    }),
  ),
  Match.exhaustive,
);

/**
 * The German words, then the English words, of a scene.
 */
export const sceneSynonyms = (scene: Scene): readonly string[] => {
  const preset = scenePresetOf(scene);

  return [...preset.german, ...preset.english];
};
