import { useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  BookOpen,
  BookmarkMinus,
  Ellipsis,
  FolderPlus,
  LockKeyhole,
  MessageCircle,
  NotebookPen,
  ScrollText,
  Sparkles,
  Star,
  Trash2,
  Pencil,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommunityPostBody } from './CommunityPostBody';
import { cardThumb, getCardById } from '@/lib/tarot-data';
import { getLesson } from '@/lib/academy-data';
import { sparkReplyPath } from '@/lib/spark-comments';

type Detail = {
  resourceSpread?: string;
  author?: string;
  context?: string;
  content?: string;
  notes?: string;
  intention?: string;
  summary?: string;
  moonPhase?: string;
  tags?: string;
  cards?: { position: string; cardId: number; reversed: boolean }[];
  scores?: Record<string, number>;
  steps?: string[];
  herbs?: string[];
  crystals?: string[];
  affirmations?: string[];
  journalPrompts?: string[];
};
export type LibraryItem = {
  kind: 'post' | 'reply' | 'spell' | 'lesson' | 'dream' | 'entry' | 'tarot' | 'chart' | 'ritual';
  id: number;
  title: string;
  savedAt: string;
  destination: string | null;
  detail: Detail | null;
  starred: boolean;
  ownEntry: boolean;
};
const labels = {
  post: 'Post',
  reply: 'Reply',
  spell: 'Spell',
  lesson: 'Academy lesson',
  dream: 'Dream',
  entry: 'Entry',
  tarot: 'Tarot reading',
  chart: 'Compatibility reading',
  ritual: 'Moon ritual',
};
export function itemTitle(item: LibraryItem) {
  if (item.kind === 'lesson') return getLesson(item.destination || '', item.title)?.title ?? item.title;
  if (item.kind === 'reply') return 'Reply from ' + (item.detail?.author || 'a Coven member');
  return item.title || labels[item.kind];
}
export function itemLink(item: LibraryItem) {
  const destination = encodeURIComponent(item.destination || '');
  switch (item.kind) {
    case 'post':
      return '/community/post/' + item.id;
    case 'reply':
      return sparkReplyPath(Number(item.destination), item.id);
    case 'spell':
      return '/spells/' + destination;
    case 'lesson':
      return '/learn/' + destination + '/' + encodeURIComponent(item.title);
    case 'dream':
      return '/dream-journal#dream-' + item.id;
    default:
      return null;
  }
}
export function ReadingDetail({ item }: { item: LibraryItem }) {
  const detail = item.detail || {};
  return (
    <div className="grim-detail">
      {[detail.content, detail.intention, detail.moonPhase, detail.summary].filter(Boolean).map((text, i) => (
        <p key={i}>{text}</p>
      ))}
      {detail.cards?.map((draw, i) => {
        const card = getCardById(draw.cardId);
        return (
          <section key={i}>
            <strong>
              {card?.name || 'Card ' + draw.cardId}
              {draw.reversed ? ' · Reversed' : ''}
            </strong>
            <small>{draw.position}</small>
            <p>{draw.reversed ? card?.reversedMeaning : card?.uprightMeaning}</p>
          </section>
        );
      })}
      {detail.scores &&
        Object.entries(detail.scores).map(([key, value]) => (
          <p key={key}>
            {key} · {value}%
          </p>
        ))}
      {(
        [
          ['Herbs', detail.herbs],
          ['Crystals', detail.crystals],
          ['Steps', detail.steps],
          ['Affirmations', detail.affirmations],
          ['Journal prompts', detail.journalPrompts],
        ] as const
      ).map(([label, values]) =>
        values?.length ? (
          <section key={label}>
            <strong>{label}</strong>
            <ul>
              {values.map((value, i) => (
                <li key={i}>{value}</li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
      {detail.resourceSpread && <Link to={'/resources#spread-' + encodeURIComponent(detail.resourceSpread)}>View spread diagram</Link>}
      {detail.notes && <p>{detail.notes}</p>}
      {detail.tags && <small>{detail.tags}</small>}
    </div>
  );
}
export async function unsaveItem(item: LibraryItem) {
  let path: string, body: object;
  switch (item.kind) {
    case 'post':
      path = '/api/community/posts/' + item.id + '/bookmark';
      body = { bookmarked: false };
      break;
    case 'reply':
      path = '/api/community/replies/' + item.id + '/like';
      body = { favorited: false };
      break;
    case 'spell':
      path = '/api/spells/' + encodeURIComponent(item.destination || '') + '/save';
      body = { saved: false };
      break;
    case 'lesson':
      path = '/api/academy/bookmarks';
      body = { topicSlug: item.destination, lessonSlug: item.title, action: 'remove' };
      break;
    default:
      throw Error('Unsupported save');
  }
  const result = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!result.ok) throw Error('Could not remove save');
}
type Props = {
  item: LibraryItem;
  onRead: () => void;
  onOrganize: () => void;
  onStar: () => Promise<void>;
  onEdit: () => void;
  onDelete: () => void;
  onUnsave: () => Promise<void>;
};
export function GrimoireCard({ item, onRead, onOrganize, onStar, onEdit, onDelete, onUnsave }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [artFailed, setArtFailed] = useState(false);
  const afterMenuClose = useRef<(() => void) | null>(null);
  async function change(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch {
      setError('Couldn’t save this change. Try again.');
    } finally {
      setBusy(false);
    }
  }
  const url = itemLink(item);
  const title = itemTitle(item);
  const type = item.kind === 'entry' ? (item.destination === 'shadow-work' ? 'Shadow Work' : item.destination) : labels[item.kind];
  const detail = item.detail || {};
  const firstDraw = detail.cards?.[0];
  const card = firstDraw && getCardById(firstDraw.cardId);
  const Icon = {
    post: MessageCircle,
    reply: MessageCircle,
    spell: Sparkles,
    lesson: BookOpen,
    dream: LockKeyhole,
    entry: NotebookPen,
    tarot: ScrollText,
    chart: Sparkles,
    ritual: Sparkles,
  }[item.kind];
  const source =
    item.kind === 'post' || item.kind === 'reply'
      ? 'Coven'
      : item.kind === 'spell'
        ? 'Spell Library'
        : item.kind === 'lesson'
          ? 'Academy'
          : item.ownEntry
            ? 'My entries'
            : 'Saved';
  const description =
    item.kind === 'reply'
      ? item.title
      : detail.content || detail.intention || detail.summary || card?.name || detail.notes;
  const preview =
    item.kind === 'post' && description?.replace(/<[^>]*>/g, '').trim() === title.trim() ? null : description;
  return (
    <li className="grim-card">
      <span className="grim-art" aria-hidden="true">
        {card?.image && !artFailed ? (
          <img src={cardThumb(card)} alt="" onError={() => setArtFailed(true)} />
        ) : (
          <Icon size={22} />
        )}
      </span>
      <div className="grim-card-body">
        <small>
          {type} <span>· {source}</span>
        </small>
        <h2>
          {url ? (
            <Link to={url}>{title}</Link>
          ) : (
            <button type="button" onClick={onRead}>
              {title}
            </button>
          )}
        </h2>
        {preview && (
          <div className="grim-excerpt">
            {item.kind === 'reply' || item.kind === 'post' ? <CommunityPostBody html={preview} /> : preview}
          </div>
        )}
        {detail.context && <p className="grim-context">In {detail.context}</p>}
        <time dateTime={item.savedAt}>
          {new Date(item.savedAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </time>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="grim-card-actions">
        <button
          aria-label={item.starred ? 'Remove star' : 'Star item'}
          aria-pressed={item.starred}
          disabled={busy}
          onClick={() => void change(onStar)}
        >
          <Star size={18} fill={item.starred ? 'currentColor' : 'none'} />
        </button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button aria-label={'Options for ' + title} disabled={busy}>
              <Ellipsis size={20} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => {
              const openDialog = afterMenuClose.current;
              if (openDialog) {
                event.preventDefault();
                afterMenuClose.current = null;
                openDialog();
              }
            }}
          >
            <DropdownMenuItem
              onSelect={() => {
                afterMenuClose.current = onOrganize;
              }}
            >
              <FolderPlus />
              Organize in collections
            </DropdownMenuItem>
            {item.kind === 'entry' && (
              <>
                <DropdownMenuItem
                  onSelect={() => {
                    afterMenuClose.current = onEdit;
                  }}
                >
                  <Pencil />
                  Edit entry
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    afterMenuClose.current = onDelete;
                  }}
                >
                  <Trash2 />
                  Delete entry
                </DropdownMenuItem>
              </>
            )}
            {['post', 'reply', 'spell', 'lesson'].includes(item.kind) && (
              <DropdownMenuItem onSelect={() => void change(onUnsave)}>
                <BookmarkMinus />
                Remove bookmark
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
