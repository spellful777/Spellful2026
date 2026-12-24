import type { SparkReading } from '@/lib/spark-reading';
import type { SparkMedia, OriginalSpark } from '@/lib/spark-media';
/**
 * Community post & reply types, plus data hooks for the thread page.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';

export interface CommunityPoll {
  id: number;
  postId: number;
  question: string;
  choices: string[];
  closeAt: string | null;
  tallies: number[];
  totalVotes: number;
  myVote: number | null;
}

export interface CommunityReply {
  hasChildren?: boolean;
  id: number;
  postId: number;
  parentId: number | null;
  body: string;
  likeCount: number;
  depth: number | null;
  createdAt: string;
  updatedAt: string;
  userId: string;
  authorName: string | null;
  authorOfficial?: boolean;
  authorImage: string | null;
  authorFrame?: string | null;
  authorPreset?: string | null;
  authorUsername: string | null;
  authorLocation: string | null;
  likedBy?: string[];
  liked: boolean;
  favorited?: boolean;
  reshared?: boolean;
  suppressLinkPreview?: boolean;
  gifUrl?: string | null;
  sparkMedia?: SparkMedia[] | null;
}

export interface CommunityPostDetail {
  forumPost?: boolean;
  id: number;
  type: 'discussion' | 'question' | 'spark';
  title: string;
  body: string;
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
  imageUrl: string | null;
  tags: string | null;
  canPinWelcome?:boolean; welcomePinned?: boolean; replyPolicy?: string | null; allowReshares?: boolean; canReply?: boolean;
  isPinned: boolean;
  isLocked: boolean;
  isHidden: boolean;
  audience: string | null;
  acceptedReplyId: number | null;
  likeCount: number;
  replyCount: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
  editedAt?: string | null;
  userId: string;
  categoryId: number;
  authorName: string | null;
  authorOfficial?: boolean;
  authorImage: string | null;
  authorFrame?: string | null;
  authorPreset?: string | null;
  authorUsername: string | null;
  authorLocation: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  poll: CommunityPoll | null;
  likedBy?: string[];
  liked: boolean;
  bookmarked: boolean;
  muted: boolean;
}

export function usePostDetail(postId: number | null, viewerId?: string | null) {
  const key = postId ? `${postId}:${viewerId ?? ''}` : null;
  const [scope, setScope] = useState<string | null>(null);
  const [post, setPost] = useState<CommunityPostDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(postId));
  const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    active.current?.abort();
    if (!postId) return;
    const request = new AbortController();
    active.current = request;
    setLoading(true);
    setError(null);
    fetch(`/api/community/posts/${postId}`, { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error(response.status === 404 || response.status === 403 ? 'Not found' : 'Could not load the conversation');
        return response.json() as Promise<CommunityPostDetail>;
      })
      .then(data => { if (!request.signal.aborted) setPost(data); })
      .catch((failure: Error) => {
        if (!request.signal.aborted) { setPost(null); setError(failure.message); }
      })
      .finally(() => {
        if (!request.signal.aborted) { setScope(key); setLoading(false); }
      });
  }, [key, postId]);

  useEffect(() => {
    load();
    function invalidate() {
      setScope(null);
      setPost(null);
      load();
    }
    window.addEventListener('spellful:peer-safety', invalidate);
    return () => { active.current?.abort(); window.removeEventListener('spellful:peer-safety', invalidate); };
  }, [load]);
  return {
    post: scope === key ? post : null,
    loading: Boolean(key) && (scope !== key || loading),
    error: scope === key ? error : null,
    reload: load,
    setPost,
  };
}

type ReplyCursor = { after: number; score: number };
type ReplyPage = { replies: CommunityReply[]; next: ReplyCursor | null };
type ReplyPages = Record<number, ReplyCursor | null>;
type Sort = 'chrono' | 'liked';

export function mergeReplyPage(previous: CommunityReply[], incoming: CommunityReply[], sort: Sort) {
  const unique = new Map(previous.map(row => [row.id, row]));
  for (const row of incoming) unique.set(row.id, row);
  return Array.from(unique.values()).sort((a, b) => (sort === 'liked'
    ? (b.likeCount ?? 0) - (a.likeCount ?? 0)
    : Date.parse(a.createdAt) - Date.parse(b.createdAt)) || a.id - b.id);
}

export function groupReplies(rows: CommunityReply[]) {
  const groups = new Map<number, CommunityReply[]>();
  const present = new Set(rows.map(row => row.id));
  for (const row of rows) {
    // A deep-link page carries a bounded, authorized slice of its ancestors.
    // Show the earliest available node until its predecessor has been fetched.
    const parent = row.parentId && present.has(row.parentId) ? row.parentId : 0;
    const group = groups.get(parent) ?? [];
    group.push(row);
    groups.set(parent, group);
  }
  return groups;
}

export function useReplies(postId: number | null, sort: Sort = 'chrono', viewerId?: string | null, focus?: number) {
  const key = postId ? JSON.stringify([postId,viewerId,sort,focus]) : null;
  const [scope, setScope] = useState<string | null>(null);
  const [replies, setReplies] = useState<CommunityReply[]>([]);
  const [pages, setPages] = useState<ReplyPages>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const active = useRef<AbortController | null>(null);
  const retryFocus = useRef<number | undefined>(undefined);

  const request = useCallback(async (parent: number, cursor?: ReplyCursor, target?: number, replace = false) => {
    if (!postId) return;
    if (active.current && !replace && !target) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(parent);
    setFailed(null);
    retryFocus.current = target;
    const params = new URLSearchParams({ sort, paged: '1' });
    if (parent > 0) params.set('parent', String(parent));
    if (cursor) {
      params.set('after', String(cursor.after));
      params.set('score', String(cursor.score));
    }
    if (target) {
      params.set('focus', String(target));
      if (!replace) params.set('contextOnly', '1');
    }
    if (replace) {
      setScope(null);
      setReplies([]);
      setPages({});
    }
    try {
      const response = await fetch('/api/community/posts/' + postId + '/replies?' + params,
        { signal: controller.signal, cache: 'no-store' });
      if (!response.ok) throw Error();
      const data: ReplyPage | CommunityReply[] = await response.json();
      const { replies: rows, next } = Array.isArray(data) ? { replies: data, next: null } : data;
      if (!Array.isArray(rows)) throw Error();
      if (controller.signal.aborted) return;
      setReplies(previous => mergeReplyPage(replace ? [] : previous, rows, sort));
      if (!target || replace) setPages(previous => ({ ...previous, [parent]: next ?? null }));
      retryFocus.current = undefined;
    } catch {
      if (!controller.signal.aborted) setFailed(parent);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setScope(key);
        setBusy(null);
      }
    }
  }, [key, postId, sort]);

  const reload = useCallback(() => void request(0, undefined, focus, true), [request, focus]);
  useEffect(() => {
    reload();
    window.addEventListener('spellful:peer-safety', reload);
    return () => {
      window.removeEventListener('spellful:peer-safety', reload);
      active.current?.abort();
      active.current = null;
    };
  }, [reload]);

  const visible = scope === key && key ? replies : [];
  const groups = useMemo(() => groupReplies(visible), [visible]);
  return {
    replies: visible, groups,
    loading: Boolean(key) && scope !== key,
    error: scope === key && failed === 0 && !pages[0],
    reload, setReplies,
    showReply: (id?: number) => id ? void request(-1, undefined, id) : reload(),
    busy, failed,
    hasMore: (parent?: CommunityReply) => {
      const id = parent?.id ?? 0;
      return pages[id] === undefined ? !!parent?.hasChildren : !!pages[id];
    },
    loadMore: (parent = 0) => void request(parent, pages[parent] ?? undefined, parent === -1 ? retryFocus.current : undefined),
  };
}
