import type { SparkReading } from '@/lib/spark-reading';
import type { SparkMedia, OriginalSpark } from '@/lib/spark-media';
/**
 * useCommunity — shared data hook for community pages.
 * Fetches categories, posts (with filter/page), and notification count.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNotificationCounts } from '@/hooks/useNotificationCounts';

export interface CommunityCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  sortOrder: number;
  postCount: number;
  isActive: boolean;
  joined?: boolean;
  membersOnly?: boolean;
}

export interface FeedReply {
  id: number;
  userId?: string;
  parentId: number | null;
  name: string | null;
  authorOfficial?: boolean;
  username: string | null;
  image: string | null;
  authorFrame?: string | null;
  authorPreset?: string | null;
  createdAt: string;
  body: string;
  gifUrl: string | null;
  sparkMedia?: SparkMedia[] | null;
}

export interface CommunityPost {
  feedRank?: number;
  id: number;
  type: 'discussion' | 'question' | 'spark';
  title: string;
  preview?: string;
  forumPost?: boolean;
  replyPreviews?: FeedReply[];
  audience?: string | null;
  postLocation?: string | null;
  sparkTopic?: string | null;
  sparkReading?: SparkReading | null;
  sparkMedia?: SparkMedia[] | null;
  reshareOf?: number | null;
  reshareCount?: number;
  reshared?: boolean;
  originalReplyId?: number | null;
  replyReshare?: boolean;
  originalSparkId?: number | null;
  originalSpark?: OriginalSpark | null;
  imageUrl?: string | null;
  tags: string | null;
  welcomePinned?: boolean; replyPolicy?: string | null; allowReshares?: boolean; canReply?: boolean;
  isPinned: boolean;
  isLocked: boolean;
  likeCount: number;
  replyCount: number;
  viewCount: number;
  acceptedReplyId: number | null;
  createdAt: string;
  categoryId: number;
  userId: string;
  authorFollowing?: boolean;
  authorFollowable?: boolean;
  authorName: string | null;
  authorOfficial?: boolean;
  authorImage: string | null;
  authorPreset?: string | null;
  authorFrame?: string | null;
  authorUsername: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  likedBy?: string[];
  liked: boolean;
  bookmarked: boolean;
}

export type PostFilter = 'feed' | 'active' | 'personalized' | 'chronological' | 'all' | 'latest' | 'popular' | 'trending' | 'discover' | 'unanswered' | 'following' | 'mine';

interface PostsResult {
  posts: CommunityPost[];
  total: number;
  page: number;
  pages: number;
  newestId?: number;
}

export function useCommunityCategories(enabled = true) {
  const [categories, setCategories] = useState<CommunityCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enabled) return;
    fetch('/api/community/categories')
      .then((r) => r.ok ? r.json() : Promise.resolve([]))
      .then((data: CommunityCategory[]) => { if (Array.isArray(data)) setCategories(data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [enabled]);

  return { categories, loading: enabled && loading };
}

export function useCommunityPosts(filter: PostFilter, category?: string, page = 1, order?: 'newest', enabled = true, kind?: 'spark' | 'discussion' | 'forum', viewerId?: string) {
  const [result, setResult] = useState<PostsResult>({ posts: [], total: 0, page: 1, pages: 0 });
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const load = useCallback(() => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError(false);

    const params = new URLSearchParams({ filter, page: String(page), limit: '20' });
    if (category) params.set('category', category);
    if (order) params.set('order', order);
    if (kind === 'forum') params.set('forum','1');
    else if (kind) params.set('kind', kind);
    const empty: PostsResult = { posts: [], total: 0, page, pages: 0 };

    fetch(`/api/community/posts?${params}`, { signal: controller.signal, cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Unable to load Coven posts');
        return response.json();
      })
      .then((data: PostsResult) => {
        if (!Array.isArray(data?.posts)) throw new Error('Invalid Coven response');
        if (!controller.signal.aborted) setResult(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult(empty);
          setError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }, [filter, category, page, order, kind]);

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      setResult({posts: [], total: 0, page, pages: 0});
      load();
    };
    refresh();
    window.addEventListener('spellful:peer-safety', refresh);
    return () => {
      pending.current?.abort();
      window.removeEventListener('spellful:peer-safety', refresh);
    };
  }, [enabled, load, page, viewerId]);

  return { ...result, loading, error, reload: load };
}

export function useCommunityNotifications() {
  return useNotificationCounts().counts.community;
}
