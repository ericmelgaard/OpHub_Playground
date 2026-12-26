// What this site calls things. The names come from its integration (Webtrition says station), so
// screens take the word from here instead of typing it. Later: integration settings, per language.
// In the code a custom product's station is a "section" (lib/servedAt.ts); people never see that word.
export const STATION = {
  one: 'station',
  many: 'stations',
  title: 'Station',
  any: 'Any station',
} as const;
