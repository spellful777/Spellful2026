import { SPARK_TOPICS } from './spark-topics';

export const interests = [...SPARK_TOPICS, 'Green Witch', 'Hedge Witch'];
// Browsing a region uses only this directory of broad, self-selected labels.
export const areas = {
  'phoenix-metro': 'Phoenix metro', 'tucson-metro': 'Tucson metro', 'southwest-us': 'Southwestern US',
  'los-angeles-metro': 'Los Angeles metro', 'bay-area': 'San Francisco Bay Area', 'pacific-northwest': 'Pacific Northwest',
  'new-york-metro': 'New York metro', 'chicago-metro': 'Chicago metro', 'atlanta-metro': 'Atlanta metro',
  'us-northeast': 'Northeastern US', 'us-midwest': 'Midwestern US', 'us-south': 'Southern US', 'us-west': 'Western US',
  'canada': 'Canada', 'latin-america': 'Latin America', 'uk-ireland': 'UK and Ireland',
  'europe': 'Continental Europe', 'africa': 'Africa', 'asia': 'Asia', 'oceania': 'Oceania',
} as const;
export type Area = keyof typeof areas;
export const isArea = (value: unknown): value is Area => typeof value === 'string' && Object.hasOwn(areas, value);
export interface DiscoverySettings { topics: string[]; personalized: boolean; listedArea: Area | null }
export const defaults: DiscoverySettings = {topics: [], personalized: true, listedArea: null};
export interface Person { id: string; name: string; username: string | null; image: string; authorOfficial: boolean; following: boolean; reason: string; detail: string }
export interface PeopleResult { people: Person[]; settings: DiscoverySettings; hasMore: boolean; relatedTopic?: string; showingExisting?: boolean }
export const peoplePath = (topic: string) => '/explore/people?' + new URLSearchParams({tab:'interests',topic});
