import { apiOrigin } from '@/lib/native-api';
import type { SparkReading } from '@/lib/spark-reading';
export type SparkMediaKind = 'photo' | 'video';
export interface SparkMedia { id: string; kind: SparkMediaKind; description?: string }
export interface SparkMediaLimits {
  photos: number;
  photoBytes: number;
  videoBytes: number;
  videoSeconds: number;
}

export const sparkMediaPath = (id: string, poster = false) =>
  `${apiOrigin}/api/community/spark-media/${id}${poster ? '/poster' : ''}`;
export const sparkMediaConfigPath = () => `${apiOrigin}/api/community/spark-media/config`;
export const isSparkMediaId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);

export interface OriginalSpark {
  allowReshares?:boolean; canReply?:boolean;
  actions?: {likeCount:number; replyCount:number; liked:boolean; saved:boolean; reshared:boolean};
  replyId?: number;
  replyBody?: string;
  recipient?: string | null;
  gifUrl?: string | null;
  id: number;
  title: string;
  authorName: string | null;
  authorUsername?: string | null;
  authorOfficial?: boolean;
  sparkTopic?: string | null;
  sparkReading?: SparkReading | null;
  sparkMedia: SparkMedia[] | null;
  imageUrl: string | null;
}
