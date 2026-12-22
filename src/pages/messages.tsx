import { PeerSafety } from '@/components/PeerSafety';
import { notifyPeerSafety, type PeerAction } from '@/lib/peer-safety';
import { feel } from '@/lib/sensory';
import { inboxFlag } from '@/lib/inbox-flag';
import { parseInboxGroups, type GroupSummary } from '@/lib/inbox-groups';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { uploadedMediaUrl } from '@/lib/native-api';
import { Link, useSearchParams, useNavigate, useLocation } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import { motion, AnimatePresence } from 'motion/react';
import { useSession } from '@/lib/auth/auth-client';
import { OnlineDot } from '@/components/OnlineDot';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Send, Lock, MessageCircle, ArrowLeft, ShieldCheck, ShieldOff,
  Trash2, FileText, Inbox, MoreVertical, RotateCcw, PenSquare,
  Search, X as XIcon, Users, Check, CheckCheck,
  CornerUpLeft, Pencil, Palette, UserCheck, Settings,
  type LucideIcon,
} from 'lucide-react';
import { ensureMessagingKeys, encryptMessage, decryptMessage } from '@/lib/dm-crypto';
import KeyRecovery from '@/components/KeyRecovery';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { messages as pageContent } from 'virtual:content';
import { usePwa } from '@/hooks/usePwa';
import { InstallBanner } from '@/components/InstallSpellful';
import MessengerWallpaperPicker, { MESSENGER_THEMES, type WallpaperPrefs } from '@/components/MessengerWallpaperPicker';
import MessengerSearchPanel from '@/components/MessengerSearchPanel';
import MessagingPrivacyModal from '@/components/MessagingPrivacyModal';
import BlockedMembersModal from '@/components/BlockedMembersModal';
import RichMessageCard, { isRichCard } from '@/components/RichMessageCard';
import ActiveNowStrip from '@/components/ActiveNowStrip';
import { useMessengerSSE } from '@/hooks/useMessengerSSE';

// ── Types ─────────────────────────────────────────────────────────────────────

type MessageStatus = 'sent' | 'draft' | 'trashed' | 'deleted';
type Folder = 'inbox' | 'drafts' | 'trash';
type CovenStatus = 'accepted' | 'pending_sent' | 'pending_received' | 'declined' | null;

interface OtherUser {
  publicKey?: string | null;
  id: string;
  name: string | null;
  image: string | null;
  username: string | null;
}

interface ConversationSummary {
  id: number;
  updatedAt: string;
  otherUser: OtherUser | null;
  lastMessage: { ciphertext: string; iv: string; senderId: string; createdAt: string; systemMessage?: string | null } | null;
  unreadCount: number;
  requestStatus?: string | null;
  requesterId?: string | null;
  isArchived?: boolean;
  isStarred?: boolean;
  isPinned?: boolean;
  isMuted?: boolean;
  isHidden?: boolean;
  isCoven?: boolean;
}

interface Reaction {
  emoji: string;
  count: number;
  userIds: string[];
}

interface GroupMessage {
  id: number;
  groupId: number;
  senderId: string;
  senderName: string | null;
  senderUsername: string | null;
  senderImage: string | null;
  content: string;
  systemMessage: string | null;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
}

interface GroupMember {
  userId: string;
  name: string | null;
  username: string | null;
  image: string | null;
  role: string;
  joinedAt: string;
}

interface GroupInvitation {
  id: number;
  groupId: number;
  groupName: string;
  inviterId: string;
  inviterName: string | null;
  inviterUsername: string | null;
  createdAt: string;
}

interface Message {
  id: number;
  conversationId: number;
  senderId: string;
  ciphertext: string;
  iv: string;
  status: MessageStatus;
  readAt: string | null;
  createdAt: string;
  plaintext?: string;
  systemMessage?: string | null; // plaintext for Spellful Team system messages
  replyToId?: number | null;
  editedAt?: string | null;
  deletedAt?: string | null;
  reactions?: Reaction[];
}

function inboxChanged() {
  window.dispatchEvent(new Event('spellful:inbox-changed'));
}

function folderQuery(folder: Folder, before?: number, target?: number | null) {
  const query = new URLSearchParams();
  if (folder !== 'inbox') query.set('status', folder === 'drafts' ? 'draft' : 'trashed');
  if (before) query.set('before', String(before));
  if (target) query.set('target', String(target));
  return query.size ? '?' + query.toString() : '';
}

function mergeMessages<T extends { id: number }>(current: T[], incoming: T[]) {
  const merged = new Map(current.map(row => [row.id, row]));
  for (const row of incoming) merged.set(row.id, row);
  return [...merged.values()].sort((a, b) => a.id - b.id);
}

const groupDisclosure = 'Spellful can read group messages. Group chats don’t use end-to-end encryption.';


function positiveMessageId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function richCardPreview(systemMessage: string): string {
  try {
    const c = JSON.parse(systemMessage) as { type?: string; emoji?: string; title?: string };
    if (['blessing', 'spell', 'ritual', 'tarot_reading'].includes(c.type ?? '')) {
      return (c.emoji ?? '✨') + ' ' + (c.title ?? 'Shared content');
    }
  } catch { /* fall through */ }
  return '✨ Welcome to Spellful!';
}

function Avatar({ user, size = 44 }: { user: OtherUser | null; size?: number }) {
  const initials = user?.name?.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() ?? '?';
  return (
    <div
      className="rounded-full overflow-hidden flex items-center justify-center flex-shrink-0"
      style={{
        width: size, height: size,
        background: 'linear-gradient(135deg, hsl(var(--accent)) 0%, hsl(var(--primary)) 100%)',
        border: '2px solid hsl(var(--border))',
      }}
    >
      {user?.image ? (
        <img src={uploadedMediaUrl(user.image)} alt={user.name ?? ''} className="w-full h-full object-cover" />
      ) : (
        <span className="font-serif font-semibold text-sm" style={{ color: 'hsl(var(--primary-foreground))' }}>
          {initials}
        </span>
      )}
    </div>
  );
}

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: 'long' });
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

// ── Responsive direct message thread ──────────────────────────────────────────────

interface DirectThreadProps {
  refreshOtherUserKey: () => Promise<void>;
  deleteConversation: () => Promise<void>;
  activeOtherUser: OtherUser | null;
  messages: Message[];
  loadingMsgs: boolean;
  folder: Folder;
  switchFolder: (f: Folder) => Promise<void>;
  myId: string;
  draft: string;
  setDraft: (v: string) => void;
  sending: boolean;
  handleSend: () => Promise<void>;
  otherUserPublicKey: string | null;
  openMenuId: number | null;
  setOpenMenuId: (id: number | null) => void;
  updateMessageStatus: (id: number, status: 'sent' | 'trashed' | 'restore') => Promise<void>;
  onBack: () => void;
  loadError: boolean;
  onRetry: () => void;
  listRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  bottomRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  otherIsTyping: boolean;
  lastReadMsgId: number | null;
  replyTo: Message | null;
  setReplyTo: (m: Message | null) => void;
  editingMsg: Message | null;
  setEditingMsg: (m: Message | null) => void;
  reactionPickerMsgId: number | null;
  setReactionPickerMsgId: (id: number | null) => void;
  toggleReaction: (msgId: number, emoji: string) => Promise<void>;
  softDeleteMessage: (msgId: number) => Promise<void>;
  wallpaper: WallpaperPrefs;
  isCoven: boolean;
  covenStatus: CovenStatus;
  covenConnectionId: number | null;
  onCovenAction: (action: 'send' | 'accept' | 'decline') => Promise<void>;
  onOpenWallpaperPicker: () => void;
  onSaveWallpaper: (prefs: WallpaperPrefs) => void;
  activeConvId: number | null;
  showSearch: boolean;
  onToggleSearch: () => void;
  onSearchJump: (messageId: number) => void;
  sendError: string | null;
  hasMoreMessages: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  deleteForSelf: (msgId: number) => void;
  showSharedMedia: boolean;
  onToggleSharedMedia: () => void;
  onReportMessage: (msgId: number) => void;
  onBlockUser: (userId: string) => void;
}

function DirectThread({
  activeOtherUser, messages, loadingMsgs, folder, switchFolder, myId,
  draft, setDraft, sending, handleSend, otherUserPublicKey,
  openMenuId, setOpenMenuId, updateMessageStatus, bottomRef, inputRef,
  onBack, loadError, onRetry, listRef, onScroll,
  otherIsTyping, lastReadMsgId,
  replyTo, setReplyTo, editingMsg, setEditingMsg,
  reactionPickerMsgId, setReactionPickerMsgId, toggleReaction,
  softDeleteMessage, wallpaper, isCoven, covenStatus, onCovenAction,
  onSaveWallpaper, activeConvId,
  showSearch, onToggleSearch, onSearchJump, sendError,
  refreshOtherUserKey, deleteConversation,
  hasMoreMessages, loadingOlder, onLoadOlder, deleteForSelf,
  showSharedMedia, onToggleSharedMedia, onReportMessage, onBlockUser,
}: DirectThreadProps) {
  const navigate = useNavigate();
  const [showWallpaperInline, setShowWallpaperInline] = React.useState(false);
  const lastOwnId = [...messages].reverse().find(msg => msg.senderId === myId && msg.status === 'sent' && !msg.systemMessage && !msg.deletedAt)?.id;
  return (
    <>
      {/* Thread header */}
      <div className="flex shrink-0 items-center gap-2 px-3 py-3 md:gap-3 md:p-4"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 0px))', borderBottom: '1px solid hsl(var(--border))' }}>
        <button type="button" className="flex h-10 w-9 shrink-0 items-center justify-center text-primary md:hidden"
          onClick={onBack} aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>
        <button
          type="button"
          onClick={() => { if (activeOtherUser) navigate(`/u/${encodeURIComponent(activeOtherUser.username || '~' + activeOtherUser.id)}`); }}
          className="relative flex-shrink-0 cursor-pointer disabled:cursor-default"
          disabled={!activeOtherUser}
          aria-label={activeOtherUser ? `View ${activeOtherUser.name ?? activeOtherUser.username ?? 'member'}'s profile` : undefined}>
          <Avatar user={activeOtherUser} size={36} />
          {activeOtherUser && (
            <div className="absolute -bottom-0.5 -right-0.5">
              <OnlineDot userId={activeOtherUser.id} size={9} />
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={() => { if (activeOtherUser) navigate(`/u/${encodeURIComponent(activeOtherUser.username || '~' + activeOtherUser.id)}`); }}
          className="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-default"
          disabled={!activeOtherUser}
          aria-label={activeOtherUser ? `View ${activeOtherUser.name ?? activeOtherUser.username ?? 'member'}'s profile` : undefined}>
          <p className="font-medium text-sm truncate hover:underline" style={{ color: 'hsl(var(--foreground))' }}>
            {activeOtherUser?.name ?? activeOtherUser?.username ?? 'Unknown'}
          </p>
          <AnimatePresence mode="wait">
            {otherIsTyping ? (
              <motion.p key="typing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="text-xs" style={{ color: 'hsl(var(--primary))' }}>
                typing…
              </motion.p>
            ) : activeOtherUser?.username ? (
              <motion.p key="username" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="truncate text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                @{activeOtherUser.username}
              </motion.p>
            ) : null}
          </AnimatePresence>
        </button>
        <div className="ml-auto flex items-center gap-1 text-xs flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }}>
          <button
            onClick={onToggleSearch}
            className="w-7 h-7 rounded-full flex items-center justify-center mr-0.5"
            style={{
              background: showSearch ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--muted))',
              color: showSearch ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
            }}
            aria-label="Search messages">
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleSharedMedia}
            className="w-7 h-7 rounded-full flex items-center justify-center mr-0.5"
            style={{
              background: showSharedMedia ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--muted))',
              color: showSharedMedia ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
            }}
            aria-label="Shared media">
            <Users className="w-3.5 h-3.5" />
          </button>
          {isCoven && (
            <button
              onClick={() => setShowWallpaperInline(v => !v)}
              className="w-7 h-7 rounded-full flex items-center justify-center mr-1 transition-all"
              style={{
                background: showWallpaperInline ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--muted))',
                color: showWallpaperInline ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
              }}
              aria-label="Chat appearance">
              <Palette className="w-3.5 h-3.5" />
            </button>
          )}
          <Lock className="w-3 h-3" style={{ color: 'hsl(var(--success))' }} />
          <span className="hidden lg:inline">{pageContent.encryptedShort}</span>
        </div>
      </div>

      {/* ── Phase 5: Search panel ── */}
      <AnimatePresence>
        {showSearch && (
          <MessengerSearchPanel
            messages={messages}
            myId={myId}
            otherUserName={activeOtherUser?.name ?? activeOtherUser?.username ?? 'Them'}
            onClose={onToggleSearch}
            onJumpTo={onSearchJump}
          />
        )}
      </AnimatePresence>

      {/* ── Shared media panel ── */}
      <AnimatePresence>
        {showSharedMedia && (
          <motion.div
            key="shared-media"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
            style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <div className="p-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold" style={{ color: 'hsl(var(--foreground))' }}>Shared links</p>
                <button onClick={onToggleSharedMedia} aria-label="Close" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  <XIcon className="w-3.5 h-3.5" />
                </button>
              </div>
              {(() => {
                const urlPattern = /https?:\/\/\S+/;
                const links = messages.filter(m => !m.deletedAt && m.plaintext && urlPattern.test(m.plaintext));
                if (links.length === 0) return (
                  <p className="text-xs text-center py-4" style={{ color: 'hsl(var(--muted-foreground))' }}>No shared links yet</p>
                );
                return (
                  <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
                    {links.slice(-20).reverse().map(m => {
                      const urlMatch = (m.plaintext ?? '').match(/https?:\/\/\S+/);
                      const url = urlMatch ? urlMatch[0] : '';
                      return (
                        <a key={m.id} href={url} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs hover:opacity-80 transition-opacity"
                          style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--primary))' }}>
                          <span className="truncate flex-1">{url}</span>
                          <span className="flex-shrink-0 text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>{formatTime(m.createdAt)}</span>
                        </a>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Inline wallpaper/appearance panel ── */}
      <AnimatePresence>
        {showWallpaperInline && (
          <motion.div
            key="wallpaper-inline"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
            style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <MessengerWallpaperPicker
              conversationId={activeConvId ?? 0}
              current={wallpaper}
              onClose={() => setShowWallpaperInline(false)}
              onSave={(prefs) => { onSaveWallpaper(prefs); setShowWallpaperInline(false); }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Folder tabs */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto px-2 pt-2 md:px-4" style={{ borderBottom: '1px solid hsl(var(--border))' }}>
        {([
          { id: 'inbox', label: 'Inbox', icon: Inbox },

          { id: 'drafts', label: 'Drafts', icon: FileText },
          { id: 'trash', label: 'Trash', icon: Trash2 },
        ] as { id: Folder; label: string; icon: LucideIcon }[]).map(tab => (
          <button key={tab.id} disabled={loadingMsgs} aria-pressed={folder === tab.id} onClick={() => void switchFolder(tab.id)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs rounded-t-lg transition-colors"
            style={{
              color: folder === tab.id ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
              borderBottom: folder === tab.id ? '2px solid hsl(var(--primary))' : '2px solid transparent',
            }}>
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3 relative md:p-4" onClick={() => setOpenMenuId(null)}>
        {/* Wallpaper background */}
        {(() => {
          const theme = MESSENGER_THEMES.find(t => t.id === wallpaper.themeId);
          const bgStyle: React.CSSProperties = wallpaper.themeId === 'custom' && wallpaper.customImageUrl
            ? { backgroundImage: `url(${wallpaper.customImageUrl})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundAttachment: 'local' }
            : theme?.backgroundStyle
              ? { background: theme.backgroundStyle }
              : {};
          return Object.keys(bgStyle).length > 0 ? (
            <>
              <div className="absolute inset-0 pointer-events-none" style={{
                ...bgStyle,
                ...(wallpaper.blurAmount > 0 ? { filter: `blur(${wallpaper.blurAmount}px)`, transform: 'scale(1.05)' } : {}),
              }} />
              {wallpaper.dimAmount > 0 && (
                <div className="absolute inset-0 pointer-events-none"
                  style={{ background: `hsl(var(--background) / ${wallpaper.dimAmount / 100})` }} />
              )}
            </>
          ) : null;
        })()}
        {/* Load older messages */}
        {hasMoreMessages && !loadingMsgs && (
          <div className="flex justify-center pt-2 pb-1">
            <button
              onClick={onLoadOlder}
              disabled={loadingOlder}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium transition-opacity hover:opacity-80 disabled:opacity-50"
              style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))', border: '1px solid hsl(var(--border))' }}>
              {loadingOlder ? (
                <><span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin inline-block" />Loading…</>
              ) : (
                <>↑ Load older messages</>
              )}
            </button>
          </div>
        )}
        <div className="flex items-center justify-center gap-1.5 py-1">
          {folder === 'inbox' && (
            <><Lock className="w-3 h-3" style={{ color: 'hsl(var(--success))' }} />
            <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Private conversation</span></>
          )}
          {folder === 'drafts' && (
            <><FileText className="w-3 h-3" style={{ color: 'hsl(var(--muted-foreground))' }} />
            <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Drafts — only visible to you</span></>
          )}
          {folder === 'trash' && (
            <><Trash2 className="w-3 h-3" style={{ color: 'hsl(var(--muted-foreground))' }} />
            <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Trash — only visible to you</span></>
          )}
        </div>

        {loadError ? (
          <div role="alert" className="py-8 text-center text-sm">
            <p className="mb-3">Couldn’t load this conversation.</p>
            <Button variant="outline" onClick={onRetry}>Try again</Button>
          </div>
        ) : loadingMsgs ? (
          <div className="flex flex-col gap-3 pt-4">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'} animate-pulse`}>
                <div className="h-10 rounded-3xl" style={{ width: `${35 + i * 12}%`, background: 'hsl(var(--muted))' }} />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center text-sm py-8" style={{ color: 'hsl(var(--muted-foreground))' }}>
            {folder === 'drafts' ? 'No drafts.' : folder === 'trash' ? 'Trash is empty.' : pageContent.emptyMessages}
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg, idx) => {
              const isMine = msg.senderId === myId;
              const isSystem = !!msg.systemMessage;
              const isRich = isRichCard(msg.systemMessage);
              const prevMsg: Message | undefined = idx > 0 ? messages[idx - 1] : undefined;
              const showDateSep = !prevMsg || new Date(msg.createdAt).toDateString() !== new Date(prevMsg.createdAt).toDateString();
              const isLastMine = isMine && msg.status === 'sent' && !isSystem && !msg.deletedAt && msg.id === lastOwnId;
              return (
                <React.Fragment key={msg.id}>
                  {showDateSep && (
                    <div className="flex items-center gap-3 py-2">
                      <div className="flex-1 h-px" style={{ background: 'hsl(var(--border))' }} />
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ color: 'hsl(var(--muted-foreground))', background: 'hsl(var(--muted))' }}>{formatDateLabel(msg.createdAt)}</span>
                      <div className="flex-1 h-px" style={{ background: 'hsl(var(--border))' }} />
                    </div>
                  )}
                  <motion.div
                    id={`msg-${msg.id}`}
                    data-message-id={msg.id}
                    tabIndex={-1}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className={'flex ' + (isMine ? 'justify-end' : 'justify-start')}>
                  <div className={isSystem ? 'w-full max-w-[90%]' : 'min-w-0 max-w-[75%] [overflow-wrap:anywhere]'} style={{ marginLeft: isSystem ? 'auto' : undefined, marginRight: isSystem ? 'auto' : undefined }}>
                    <div className="relative group">
                      {isRich && msg.systemMessage ? (
                        <RichMessageCard systemMessage={msg.systemMessage} isMine={isMine} />
                      ) : isSystem ? (
                        <div className="rounded-2xl overflow-hidden"
                          style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}>
                          <img
                            src="/airo-assets/images/logo/official-white"
                            alt="Welcome to Spellful"
                            className="w-full object-cover"
                            style={{ maxHeight: 180 }}
                            loading="eager"
                          />
                          <div className="px-5 py-4 text-sm whitespace-pre-line"
                            style={{ color: 'hsl(var(--foreground))', lineHeight: 1.7, fontFamily: 'var(--font-sans)' }}>
                            {msg.plaintext}
                          </div>
                          <div className="px-5 pb-3 text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                            {formatTime(msg.createdAt)}
                          </div>
                        </div>
                      ) : (
                      <div>
                        {/* Reply-to quote */}
                        {msg.replyToId && (() => {
                          const quoted = messages.find(m => m.id === msg.replyToId);
                          return quoted ? (
                            <div className="mb-1 px-3 py-1.5 rounded-xl text-xs border-l-2"
                              style={{
                                background: 'hsl(var(--card))',
                                borderLeftColor: 'hsl(var(--accent))',
                                color: 'hsl(var(--muted-foreground))',
                              }}>
                              <span className="font-medium mr-1">{quoted.senderId === myId ? 'You' : (activeOtherUser?.name ?? activeOtherUser?.username ?? 'Them')}:</span>
                              <span className="line-clamp-1">{quoted.deletedAt ? 'Message deleted' : (quoted.plaintext ?? '🔒')}</span>
                            </div>
                          ) : null;
                        })()}
                        {/* Bubble */}
                        <div className="px-4 py-2.5 text-sm"
                          style={{
                            background: msg.deletedAt ? 'transparent' : msg.status === 'draft' ? 'hsl(var(--muted))' : isMine ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                            color: msg.deletedAt ? 'hsl(var(--muted-foreground))' : msg.status === 'draft' ? 'hsl(var(--muted-foreground))' : isMine ? 'hsl(var(--primary-foreground))' : 'hsl(var(--foreground))',
                            borderRadius: isMine ? '18px 18px 4px 18px' : '18px 18px 18px 4px',
                            opacity: msg.status === 'draft' ? 0.75 : 1,
                            border: msg.deletedAt ? '1px dashed hsl(var(--border))' : msg.status === 'draft' ? '1px dashed hsl(var(--border))' : undefined,
                            fontStyle: msg.deletedAt ? 'italic' : undefined,
                          }}>
                          {msg.deletedAt ? 'Message deleted' : (msg.plaintext ?? '🔒 Encrypted')}
                          {msg.status === 'draft' && !msg.deletedAt && (
                            <span className="ml-2 text-xs italic" style={{ color: 'hsl(var(--muted-foreground))' }}>Draft</span>
                          )}
                        </div>
                      </div>
                      )}
                      {!msg.deletedAt && (!isSystem || isRich) && (
                        <div className={'flex flex-wrap items-center gap-1 mt-1 ' + (isMine ? 'justify-end' : 'justify-start')}>
                          {msg.status === 'sent' && <>
                          {/* Reaction picker trigger */}
                          <div className="relative">
                            <button
                              onClick={(e) => { e.stopPropagation(); setReactionPickerMsgId(reactionPickerMsgId === msg.id ? null : msg.id); }}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-sm hover:scale-110 transition-transform"
                              style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}
                              aria-haspopup="dialog" aria-expanded={reactionPickerMsgId === msg.id} aria-label="React">
                              😊
                            </button>
                            {reactionPickerMsgId === msg.id && (
                              <Dialog open onOpenChange={open => { if (!open) setReactionPickerMsgId(null); }}>
                                <DialogContent className="z-[81] max-h-[85dvh] w-[90vw] max-w-xs overflow-y-auto rounded-2xl" overlayClassName="z-[80]" onClick={e => e.stopPropagation()}>
                                  <DialogTitle className="font-serif">React to message</DialogTitle>
                                  <DialogDescription className="sr-only">Choose an emoji or select your reaction again to remove it.</DialogDescription>
                                  <div className="grid grid-cols-4 place-items-center gap-1">
                                  {['👍', '❤️', '✨', '🌙', '🔮', '🕯️', '🌿', '⚡'].map(emoji => {
                                    const myReaction = msg.reactions?.find(r => r.emoji === emoji && r.userIds.includes(myId));
                                    return (
                                      <button key={emoji} onClick={() => void toggleReaction(msg.id, emoji)}
                                        className="text-xl hover:scale-110 transition-transform rounded-full w-11 h-11 flex items-center justify-center"
                                        style={{ background: myReaction ? 'hsl(var(--primary) / 0.2)' : 'transparent' }}
                                        aria-label={emoji} aria-pressed={!!myReaction}>
                                        {emoji}
                                      </button>
                                    );
                                  })}
                                  </div>
                                </DialogContent>
                              </Dialog>
                            )}
                          </div>
                          {/* Reply */}
                          <button
                            onClick={() => { setReplyTo(msg); setReactionPickerMsgId(null); }}
                            className="w-7 h-7 rounded-full flex items-center justify-center hover:scale-110 transition-transform"
                            style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}
                            aria-label="Reply">
                            <CornerUpLeft className="w-3.5 h-3.5" />
                          </button>
                          </>}
                          <div className="relative">
                              <button
                                onClick={(e) => { e.stopPropagation(); setOpenMenuId(openMenuId === msg.id ? null : msg.id); }}
                                aria-expanded={openMenuId === msg.id}
                                className="w-7 h-7 rounded-full flex items-center justify-center hover:scale-110 transition-transform"
                                style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}
                                aria-haspopup="dialog" aria-label="Message options">
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                              {openMenuId === msg.id && (
                                <Dialog open onOpenChange={open => { if (!open) setOpenMenuId(null); }}>
                                <DialogContent className="z-[81] max-h-[85dvh] w-[92vw] max-w-xs gap-1 overflow-y-auto rounded-2xl p-4 [&_button]:min-h-10" overlayClassName="z-[80]" onClick={e => e.stopPropagation()}>
                                  <DialogTitle className="font-serif">Message options</DialogTitle>
                                  <DialogDescription className="sr-only">{isMine ? 'Your message' : 'Received message'}</DialogDescription>
                                  {isMine && !isSystem && msg.status === 'sent' && (
                                    <button onClick={() => { setDraft(msg.plaintext ?? ''); setEditingMsg(msg); setOpenMenuId(null); }}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                      style={{ color: 'hsl(var(--foreground))' }}>
                                      <Pencil className="w-3.5 h-3.5" />Edit
                                    </button>
                                  )}
                                  {isMine && msg.status === 'draft' && (
                                    <button onClick={() => void updateMessageStatus(msg.id, 'sent')}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                      style={{ color: 'hsl(var(--success))' }}>
                                      <Send className="w-3.5 h-3.5" />Send now
                                    </button>
                                  )}
                                  {isMine && msg.status === 'trashed' && (
                                    <button onClick={() => void updateMessageStatus(msg.id, 'restore')}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                      style={{ color: 'hsl(var(--foreground))' }}>
                                      <RotateCcw className="w-3.5 h-3.5" />Restore to drafts
                                    </button>
                                  )}
                                  {isMine && !isSystem && msg.status !== 'trashed' && (
                                    <button onClick={() => void updateMessageStatus(msg.id, 'trashed')}
                                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                      style={{ color: 'hsl(var(--warning))' }}>
                                      <Trash2 className="w-3.5 h-3.5" />Move to trash
                                    </button>
                                  )}
                                  <button onClick={() => { deleteForSelf(msg.id); setOpenMenuId(null); }}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                    style={{ color: 'hsl(var(--muted-foreground))' }}>
                                    <Trash2 className="w-3.5 h-3.5" />Delete for me
                                  </button>
                                  {isMine && !isSystem && msg.status === 'sent' && <button onClick={() => void softDeleteMessage(msg.id)}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                    style={{ color: 'hsl(var(--destructive))' }}>
                                    <Trash2 className="w-3.5 h-3.5" />Delete for everyone
                                  </button>}
                                  {!isMine && (
                                    <>
                                      <div style={{ borderTop: '1px solid hsl(var(--border))' }} className="my-1" />
                                      <button onClick={() => { setOpenMenuId(null); onReportMessage(msg.id); }}
                                        className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                        style={{ color: 'hsl(var(--destructive))' }}>
                                        🚩 Report message
                                      </button>
                                      {activeOtherUser && (
                                        <button onClick={() => { setOpenMenuId(null); onBlockUser(activeOtherUser.id); }}
                                          className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:opacity-80"
                                          style={{ color: 'hsl(var(--destructive))' }}>
                                          🚫 Block member
                                        </button>
                                      )}
                                    </>
                                  )}
                                </DialogContent>
                                </Dialog>
                              )}
                            </div>
                        </div>
                      )}
                    </div>
                    {/* Reactions row */}
                    {!isSystem && (msg.reactions?.length ?? 0) > 0 && (
                      <div className={'flex flex-wrap gap-1 mt-1 ' + (isMine ? 'justify-end' : 'justify-start')}>
                        {(msg.reactions ?? []).map(r => (
                          <button key={r.emoji} onClick={() => void toggleReaction(msg.id, r.emoji)}
                            className="flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs hover:opacity-80 transition-opacity"
                            style={{
                              background: r.userIds.includes(myId) ? 'hsl(var(--primary) / 0.2)' : 'hsl(var(--muted))',
                              border: r.userIds.includes(myId) ? '1px solid hsl(var(--primary) / 0.4)' : '1px solid hsl(var(--border))',
                              color: 'hsl(var(--foreground))',
                            }}>
                            <span>{r.emoji}</span>
                            <span style={{ color: 'hsl(var(--muted-foreground))' }}>{r.count}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {!isSystem && (
                    <div className={'flex items-center gap-1.5 text-xs px-1 ' + (isMine ? 'justify-end' : 'justify-start')}
                      style={{ color: 'hsl(var(--muted-foreground))' }}>
                      {formatTime(msg.createdAt)}
                      {msg.editedAt && !msg.deletedAt && <span className="italic">· edited</span>}
                      {isMine && isLastMine && (
                        <span className="flex items-center gap-0.5">
                          {(lastReadMsgId !== null && msg.id === lastReadMsgId) || msg.readAt
                            ? <><CheckCheck className="w-3 h-3" style={{ color: 'hsl(var(--success))' }} /><span style={{ color: 'hsl(var(--success))' }}>Read</span></>
                            : <><Check className="w-3 h-3" /><span>Sent</span></>
                          }
                        </span>
                      )}
                    </div>
                    )}
                  </div>
                  </motion.div>
                </React.Fragment>
              );
            })}
            {otherIsTyping && (
              <motion.div
                key="typing"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="flex justify-start">
                <div className="flex items-center gap-2 px-4 py-2.5 rounded-[18px_18px_18px_4px]"
                  style={{ background: 'hsl(var(--muted))', maxWidth: '80px' }}>
                  <span className="flex gap-1">
                    {[0, 1, 2].map(i => (
                      <span key={i} className="w-1.5 h-1.5 rounded-full animate-bounce"
                        style={{ background: 'hsl(var(--muted-foreground))', animationDelay: i * 0.15 + 's' }} />
                    ))}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
        {/* Coven accepted notification */}
        {folder === 'inbox' && !loadingMsgs && !loadError && covenStatus === 'accepted' && messages.length === 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center gap-1 py-6 px-4 text-center">
            <span className="text-2xl">✨</span>
            <p className="text-sm font-medium" style={{ color: 'hsl(var(--primary))' }}>
              You're now Coven friends with {activeOtherUser?.name ?? activeOtherUser?.username ?? 'them'}!
            </p>
            <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Send your first message.</p>
          </motion.div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Coven connection banner — shown when not yet accepted friends */}
      {folder === 'inbox' && covenStatus !== 'accepted' && (
        <div className="px-4 py-3 flex flex-col gap-2" style={{ borderTop: '1px solid hsl(var(--border))', background: 'hsl(var(--muted))' }}>
          {covenStatus === null && (
            <>
              <p className="text-xs text-center" style={{ color: 'hsl(var(--muted-foreground))' }}>
                You can also invite this member to your Coven.
              </p>
              <button
                onClick={() => void onCovenAction('send')}
                className="w-full py-2 rounded-full text-sm font-medium transition-opacity hover:opacity-80"
                style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                Send Coven Request
              </button>
            </>
          )}
          {covenStatus === 'pending_sent' && (
            <p className="text-xs text-center py-1" style={{ color: 'hsl(var(--muted-foreground))' }}>
              ✨ Coven request sent — waiting for {activeOtherUser?.name ?? activeOtherUser?.username ?? 'them'} to accept.
            </p>
          )}
          {covenStatus === 'pending_received' && (
            <>
              <p className="text-xs text-center" style={{ color: 'hsl(var(--muted-foreground))' }}>
                {activeOtherUser?.name ?? activeOtherUser?.username ?? 'They'} sent you a Coven request.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => void onCovenAction('accept')}
                  className="flex-1 py-2 rounded-full text-sm font-medium transition-opacity hover:opacity-80"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                  Accept
                </button>
                <button
                  onClick={() => void onCovenAction('decline')}
                  className="flex-1 py-2 rounded-full text-sm font-medium transition-opacity hover:opacity-80"
                  style={{ background: 'hsl(var(--muted-foreground) / 0.2)', color: 'hsl(var(--foreground))' }}>
                  Decline
                </button>
              </div>
            </>
          )}
          {covenStatus === 'declined' && (
            <p className="text-xs text-center py-1" style={{ color: 'hsl(var(--muted-foreground))' }}>
              Coven request was declined.
            </p>
          )}
        </div>
      )}

      {/* Send bar — always shown in inbox regardless of Coven status */}
      {folder === 'inbox' && (
        <div className="shrink-0 p-3 md:p-4" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))', borderTop: '1px solid hsl(var(--border))' }}>
          <>
              {/* Reply-to context bar */}
              <AnimatePresence>
                {replyTo && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2 mb-2 px-3 py-2 rounded-xl"
                    style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}>
                    <CornerUpLeft className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'hsl(var(--accent))' }} />
                    <span className="text-xs flex-1 truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>
                      <span className="font-medium" style={{ color: 'hsl(var(--foreground))' }}>
                        {replyTo.senderId === myId ? 'You' : (activeOtherUser?.name ?? activeOtherUser?.username ?? 'Them')}:
                      </span>{' '}
                      {replyTo.plaintext ?? '🔒'}
                    </span>
                    <button onClick={() => setReplyTo(null)} aria-label="Cancel reply"
                      className="flex-shrink-0 hover:opacity-70" style={{ color: 'hsl(var(--muted-foreground))' }}>
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}
                {/* Edit context bar */}
                {editingMsg && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2 mb-2 px-3 py-2 rounded-xl"
                    style={{ background: 'hsl(var(--primary) / 0.1)', border: '1px solid hsl(var(--primary) / 0.3)' }}>
                    <Pencil className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'hsl(var(--primary))' }} />
                    <span className="text-xs flex-1" style={{ color: 'hsl(var(--primary))' }}>Editing message</span>
                    <button onClick={() => { setEditingMsg(null); setDraft(''); }} aria-label="Cancel edit"
                      className="flex-shrink-0 hover:opacity-70" style={{ color: 'hsl(var(--primary))' }}>
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
              <form onSubmit={(e) => { e.preventDefault(); void handleSend(); }} className="flex items-center gap-2">
                <Input
                  ref={inputRef}
                  value={draft}
                  aria-label={editingMsg ? 'Edit message' : 'Write a message'}
                  onChange={e => setDraft(e.target.value)}
                  disabled={!otherUserPublicKey || loadingMsgs || !!loadError}
                  placeholder={!otherUserPublicKey ? 'Waiting for private messaging setup…' : editingMsg ? 'Edit your message…' : 'Write a message…'}
                  className="flex-1 rounded-full bg-muted border-border"
                  maxLength={2000}
                  autoComplete="off"
                />
                <Button type="submit" aria-label={editingMsg ? 'Save edit' : 'Send message'} size="icon" disabled={!otherUserPublicKey || !draft.trim() || sending || loadingMsgs || loadError}
                  className="rounded-full bg-primary text-primary-foreground flex-shrink-0">
                  {editingMsg ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                </Button>
              </form>
              {sendError && (
                <p role="alert" className="text-xs text-center px-2" style={{ color: 'hsl(var(--destructive))' }}>{sendError}</p>
              )}
              {!otherUserPublicKey && !sendError && (
                <p className="text-xs text-center" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  Private messaging is unavailable until this member signs in.{' '}
                  <button type="button" className="underline" onClick={() => void refreshOtherUserKey()}>Check again</button>
                </p>
              )}
              <div className="flex items-center justify-center gap-2 mt-1.5">
                <Lock className="w-2.5 h-2.5" style={{ color: 'hsl(var(--success))' }} />
                <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Private conversation</span>
                <button
                  onClick={() => {
                    if (window.confirm('Delete this conversation for you? The other person keeps their history.')) {
                      void deleteConversation();
                    }
                  }}
                  className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full transition-opacity hover:opacity-80"
                  style={{ background: 'hsl(var(--destructive) / 0.12)', color: 'hsl(var(--destructive))' }}
                  aria-label="Delete conversation">
                  <Trash2 className="w-3 h-3" />Delete
                </button>
              </div>
            </>
        </div>
      )}
    </>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function MessagesPage() {
  const { session } = useSession();
  // Never reuse a different member’s decrypted state or asynchronous work.
  return <MemberInbox key={session?.user.id ?? 'guest'} />;
}

function MemberInbox() {
  const { session, isPending } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const directConversationId = positiveMessageId(searchParams.get('conversation'));
  const directMessageId = positiveMessageId(searchParams.get('message'));
  const directGroupId = positiveMessageId(searchParams.get('group'));
  const invalidMessageLink = (searchParams.has('group') && (!directGroupId || !!directConversationId))
    || (searchParams.has('conversation') && !directConversationId)
    || (searchParams.has('message') && (!directMessageId || !directConversationId));
  const fromActivity = (location.state as { fromActivity?: boolean } | null)?.fromActivity === true;
  function returnToActivity() {
    if (fromActivity && Number(window.history.state?.idx) > 0) navigate(-1);
    else navigate('/community/notifications');
  }
  const [messageLinkError, setMessageLinkError] = useState<string | null>(null);
  const [viewingMessageId, setViewingMessageId] = useState<number | null>(null);
  const messageTargetRef = useRef<number | null>(null);
  const openedDirectLink = useRef('');
  const focusedTarget = useRef<number | null>(null);
  const threadOpenGeneration = useRef(0);
  const folderLoadGeneration = useRef(0);
  const backgroundGeneration = useRef(0);
  const sharePost = searchParams.get('sharePost');
  const sharingPost = !!sharePost && /^[1-9]\d{0,9}$/.test(sharePost);
  function clearShare() {
    if (sharingPost) setSearchParams(params => { const next = new URLSearchParams(params); next.delete('sharePost'); return next; }, {replace:true});
  }

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeOtherUser, setActiveOtherUser] = useState<OtherUser | null>(null);
  const [otherUserPublicKey, setOtherUserPublicKey] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [convLoadError, setConvLoadError] = useState(false);
  const [isOffline, setIsOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [threadLoadError, setThreadLoadError] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [keyReady, setKeyReady] = useState(false);
  const [keyError, setKeyError] = useState<unknown>(null);
  const [keyRefresh, setKeyRefresh] = useState(0);
  const [actionError, setActionError] = useState('');
  const [reportError, setReportError] = useState('');
  const [connected, setConnected] = useState(false);
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible');
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  const [atBottom, setAtBottom] = useState(true);
  const readThrough = useRef(new Map<string, number>());
  const latestDraft = useRef(new Map<number, number>());
  const draftWrites = useRef(Promise.resolve());
  const pendingDraft = useRef<(() => void) | null>(null);
  const draftChanged = useRef(false);
  const sendRetry = useRef<{ conversationId: number; text: string; replyToId?: number; key: string } | null>(null);
  const groupRetry = useRef<{ groupId: number; text: string; key: string } | null>(null);
  const [groupActionError, setGroupActionError] = useState('');
  const [groupHasMore, setGroupHasMore] = useState(false);
  const [groupLoadingOlder, setGroupLoadingOlder] = useState(false);
  const [invitePending, setInvitePending] = useState<number | null>(null);
  const [pickedMembers, setPickedMembers] = useState<OtherUser[]>([]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const media = window.matchMedia('(max-width: 767px)');
    const resize = () => setMobile(media.matches);
    const visibility = () => setVisible(document.visibilityState === 'visible');
    media.addEventListener?.('change', resize);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      mounted.current = false;
      ++threadOpenGeneration.current;
      ++folderLoadGeneration.current;
      media.removeEventListener?.('change', resize);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  const [mobileView, setMobileView] = useState<'list' | 'thread'>('list');
  const [folder, setFolder] = useState<Folder>('inbox');
  type MsgRequest = { id: number; conversationId: number; requesterId: string; requesterPublicKey?: string | null; status: string; createdAt: string | null; requesterName: string | null; requesterUsername: string | null; requesterImage: string | null; latest?: { ciphertext: string; iv: string; createdAt: string } | null };
  const [msgRequests, setMsgRequests] = useState<MsgRequest[]>([]);
  const [msgRequestsLoaded, setMsgRequestsLoaded] = useState(false);
  const [requestActionId, setRequestActionId] = useState<number | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  // Install state managed by shared InstallBanner component
  const [testNotifStatus, setTestNotifStatus] = useState<'idle' | 'sending' | 'sent' | 'unavailable' | 'unregistered' | 'error'>('idle');

  // ── Inbox search + filter ─────────────────────────────────────────────────
  const [inboxSearch, setInboxSearch] = useState('');
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'read' | 'requests' | 'groups' | 'archived'>(searchParams.get('circle') === 'new' ? 'groups' : 'all');
  const [showPrivacySettings, setShowPrivacySettings] = useState(false);
  const [showBlockedMembers, setShowBlockedMembers] = useState(false);
  const [reportingMsgId, setReportingMsgId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  // ── Realtime: typing + receipts ───────────────────────────────────────────
  const [otherIsTyping, setOtherIsTyping] = useState(false);
  const [lastReadMsgId, setLastReadMsgId] = useState<number | null>(null);
  const lastTyping = useRef({ id: 0, time: 0 });

  // ── Phase 3: reply-to, edit, reactions ───────────────────────────────────
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<number | null>(null);

  // ── Phase 4: wallpaper / theme ────────────────────────────────────────────
  const defaultWallpaper: WallpaperPrefs = { themeId: 'default', customImageUrl: null, dimAmount: 40, blurAmount: 0 };
  const [wallpaper, setWallpaper] = useState<WallpaperPrefs>(defaultWallpaper);
  const [isCoven, setIsCoven] = useState(false);
  const [covenStatus, setCovenStatus] = useState<CovenStatus>(null);
  const [covenConnectionId, setCovenConnectionId] = useState<number | null>(null);
  // showWallpaperPicker removed — wallpaper now inline

  // ── Phase 5: message search ───────────────────────────────────────────────
  const [showSearch, setShowSearch] = useState(false);


  // ── Pagination ────────────────────────────────────────────────────────────
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [oldestMsgId, setOldestMsgId] = useState<number | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // ── Shared media panel ────────────────────────────────────────────────────
  const [showSharedMedia, setShowSharedMedia] = useState(false);

  // ── Batch presence for inbox list ─────────────────────────────────────────
  const [batchPresence, setBatchPresence] = useState<Record<string, { online: boolean; lastSeen: string | null }>>({});

  // ── Conversation-level context menu (archive / star / pin / mute / delete-for-me) ──
  const [convMenuId, setConvMenuId] = useState<number | null>(null);

  // ── New message compose sheet ─────────────────────────────────────────────
  const [showCompose, setShowCompose] = useState(sharingPost);
  useEffect(() => { if (sharingPost) setShowCompose(true); }, [sharingPost, sharePost]);
  const [composeQuery, setComposeQuery] = useState('');
  const [composeError, setComposeError] = useState('');
  useEffect(() => { setComposeError(''); }, [showCompose, composeQuery]);
  const [composeResults, setComposeResults] = useState<OtherUser[]>([]);
  const [composeSearching, setComposeSearching] = useState(false);
  const [composeStarting, setComposeStarting] = useState<string | null>(null);

  // ── Groups ────────────────────────────────────────────────────────────────
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [friends, setFriends] = useState<OtherUser[]>([]);
  const [groupsLoadError, setGroupsLoadError] = useState(false);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([]);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [loadingGroupMsgs, setLoadingGroupMsgs] = useState(false);
  const [groupDraft, setGroupDraft] = useState('');
  const [sendingGroup, setSendingGroup] = useState(false);
  const [groupSendError, setGroupSendError] = useState<string | null>(null);
  const [showCreateGroup, setShowCreateGroup] = useState(() => searchParams.get('circle') === 'new');
  const [showGroupInvitations, setShowGroupInvitations] = useState(false);
  const [groupInvitations, setGroupInvitations] = useState<GroupInvitation[]>([]);
  const [loadingGroupInvitations, setLoadingGroupInvitations] = useState(false);
  // Create group form state
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');
  const [newGroupMemberIds, setNewGroupMemberIds] = useState<string[]>([]);
  const [newGroupMemberSearch, setNewGroupMemberSearch] = useState('');
  const [newGroupMemberResults, setNewGroupMemberResults] = useState<OtherUser[]>([]);
  const [groupSearchStatus, setGroupSearchStatus] = useState<'idle' | 'loading' | 'empty' | 'error'>('idle');
  const [safetyVersion, setSafetyVersion] = useState(0);
  const safetyGeneration = useRef(0);
  const [creatingGroup, setCreatingGroup] = useState(false);

  // horoscope state removed — strip removed from inbox per redesign spec
  const bottomRef = useRef<HTMLDivElement>(null);
  const mobileMessageList = useRef<HTMLDivElement>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const myId = (session?.user as { id?: string } | undefined)?.id ?? '';

  const push = usePwa(isPending ? '' : myId);

  // horoscope fetch removed — strip removed from inbox per redesign spec

  const groupLoadGeneration = useRef(0);
  const loadGroups = useCallback(async () => {
    const generation = ++groupLoadGeneration.current;
    setLoadingGroups(true);
    setGroupsLoadError(false);
    try {
      const response = await fetch('/api/groups', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load groups');
      const rows = parseInboxGroups(await response.json());
      if (generation === groupLoadGeneration.current) setGroups(rows);
    } catch {
      if (generation === groupLoadGeneration.current) setGroupsLoadError(true);
    } finally {
      if (generation === groupLoadGeneration.current) setLoadingGroups(false);
    }
  }, []);

  useEffect(() => {
    if (!myId || !visible) return;
    void loadGroups();
    void loadGroupInvitations();
    const timer = setInterval(() => { void loadGroups(); void loadGroupInvitations(); }, connected ? 120000 : 30000);
    return () => clearInterval(timer);
  }, [myId, visible, connected, loadGroups]);

  useEffect(() => {
    setFriends([]);
    if (!myId) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/coven', {
          credentials: 'include',
          signal: controller.signal,
        });
        if (!response.ok) return;
        const { connections } = await response.json() as {
          connections: Array<{
            status: string;
            requesterId: string;
            receiverId: string;
            otherName: string | null;
            otherUsername: string | null;
            otherImage: string | null;
          }>;
        };
        const accepted = new Map<string, OtherUser>();
        for (const connection of connections) {
          if (connection.status !== 'accepted') continue;
          const id = connection.requesterId === myId ? connection.receiverId : connection.requesterId;
          accepted.set(id, { id, name: connection.otherName, username: connection.otherUsername, image: connection.otherImage });
        }
        if (!controller.signal.aborted) setFriends([...accepted.values()]);
      } catch { /* Inbox remains available if friends cannot be loaded. */ }
    })();
    return () => controller.abort();
  }, [myId]);

  function closeThread() {
    draftChanged.current = false;
    ++threadOpenGeneration.current;
    ++folderLoadGeneration.current;
    activeConvIdRef.current = null;
    activeGroupIdRef.current = null;
    setActiveConvId(null);
    setLoadingMsgs(false);
    setLoadingGroupMsgs(false);
    setThreadLoadError(false);
    setActiveOtherUser(null);
    setOtherUserPublicKey(null);
    setMessages([]);
    setDraft('');
    setReplyTo(null);
    setEditingMsg(null);
    setSending(false);
    setSendError(null);
    setActiveGroupId(null);
    setGroupMessages([]);
    setGroupMembers([]);
    setGroupDraft('');
    setSendingGroup(false);
    setGroupSendError(null);
    setGroupHasMore(false);
    setGroupLoadingOlder(false);
    setOpenMenuId(null);
    setReactionPickerMsgId(null);
    setMobileView('list');
    setFolder('inbox');
    setViewingMessageId(null);
    messageTargetRef.current = null;
    setAtBottom(true);
    setShowSearch(false);
    setShowSharedMedia(false);
    setMessageLinkError(null);
  }

  async function loadGroupThread(groupId: number, mode: 'open' | 'older' | 'refresh' = 'open') {
    const generation = threadOpenGeneration.current;
    const safety = safetyGeneration.current;
    const current = () => generation === threadOpenGeneration.current && safety === safetyGeneration.current && activeGroupIdRef.current === groupId;
    if (mode === 'open') setLoadingGroupMsgs(true);
    if (mode === 'older') setGroupLoadingOlder(true);
    try {
      const before = mode === 'older' && groupMessages[0] ? '?before=' + groupMessages[0].id : '';
      const [msgsRes, membersRes] = await Promise.all([
        fetch(`/api/groups/${groupId}/messages${before}`, { credentials: 'include' }),
        mode === 'open' ? fetch(`/api/groups/${groupId}/members`, { credentials: 'include' }) : null,
      ]);
      if (!msgsRes.ok) {
        if (current() && [403, 404].includes(msgsRes.status)) closeThread();
        throw new Error();
      }
      const data = await msgsRes.json() as { messages: GroupMessage[]; hasMore?: boolean };
      if (!current()) return;
      setGroupMessages(prev => mergeMessages(prev, data.messages));
      if (mode !== 'refresh') setGroupHasMore(!!data.hasMore);
      if (membersRes?.ok) {
        const details = await membersRes.json() as { members: GroupMember[] };
        if (current()) setGroupMembers(details.members ?? []);
      }
    } catch {
      if (current()) setGroupSendError('Couldn’t refresh this group. Reopen it to try again.');
    } finally {
      if (current()) { setLoadingGroupMsgs(false); setGroupLoadingOlder(false); }
    }
  }

  async function openGroupThread(groupId: number) {
    pendingDraft.current?.();
    closeThread();
    activeGroupIdRef.current = groupId;
    setActiveGroupId(groupId);
    setMobileView('thread');
    await loadGroupThread(groupId);
  }

  async function sendGroupMessage() {
    if (!groupDraft.trim() || !activeGroupId || sendingGroup) return;
    const generation = threadOpenGeneration.current;
    const current = () => generation === threadOpenGeneration.current && activeGroupIdRef.current === activeGroupId;
    setSendingGroup(true);
    setGroupSendError(null);
    const content = groupDraft.trim();
    if (groupRetry.current?.groupId !== activeGroupId || groupRetry.current.text !== content) {
      groupRetry.current = { groupId: activeGroupId, text: content, key: crypto.randomUUID() };
    }
    try {
      const res = await fetch(`/api/groups/${activeGroupId}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ content, idempotencyKey: groupRetry.current.key }),
      });
      if (!res.ok || !Number.isSafeInteger((await res.json()).messageId)) throw new Error();
      if (!current()) return;
      groupRetry.current = null;
      feel('message');
      setGroupDraft(latest => latest === groupDraft ? '' : latest);
      await loadGroupThread(activeGroupId, 'refresh');
      void loadGroups();
    } catch {
      if (current()) setGroupSendError('Couldn’t confirm delivery. Try sending again.');
    } finally {
      if (current()) setSendingGroup(false);
    }
  }

  async function createGroup() {
    if (!newGroupName.trim() || newGroupMemberIds.length === 0 || creatingGroup) return;
    setGroupActionError('');
    setCreatingGroup(true);
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: newGroupName.trim(), description: newGroupDescription.trim(), memberIds: newGroupMemberIds }),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => null);
        setGroupActionError(result?.error ?? 'Could not create your group.');
        return;
      } else {
        const data = await res.json() as { groupId: number; name: string };
        setShowCreateGroup(false);
        setNewGroupName('');
        setNewGroupDescription('');
        setNewGroupMemberIds([]);
        setPickedMembers([]);
        setNewGroupMemberSearch('');
        setNewGroupMemberResults([]);
        setInboxFilter('groups');
        await loadGroups();
        await openGroupThread(data.groupId);
      }
    } catch { setGroupActionError('Could not create your group. Try again.'); }
    setCreatingGroup(false);
  }

  const invitationsGeneration = useRef(0);
  async function loadGroupInvitations() {
    const generation = ++invitationsGeneration.current;
    setLoadingGroupInvitations(true);
    try {
      const res = await fetch('/api/groups/invitations', { credentials: 'include' });
      if (!res.ok) throw new Error();
      const data = await res.json() as { invitations: GroupInvitation[] };
      if (generation === invitationsGeneration.current) setGroupInvitations(data.invitations ?? []);
    } catch {
      if (generation === invitationsGeneration.current) setGroupActionError('Could not load invitations.');
    } finally {
      if (generation === invitationsGeneration.current) setLoadingGroupInvitations(false);
    }
  }

  async function respondToGroupInvitation(invitationId: number, accept: boolean) {
    if (invitePending) return;
    setInvitePending(invitationId);
    setGroupActionError('');
    try {
      const endpoint = accept ? 'accept' : 'decline';
      const res = await fetch(`/api/groups/invitations/${invitationId}/${endpoint}`, {
        method: 'POST', credentials: 'include',
      });
      if (!res.ok) throw new Error();
      ++invitationsGeneration.current;
      setLoadingGroupInvitations(false);
      setGroupInvitations(prev => prev.filter(inv => inv.id !== invitationId));
      inboxChanged();
      if (accept) await loadGroups();
    } catch {
      setGroupActionError('Could not update the invitation. Please try again.');
    } finally { setInvitePending(null); }
  }

  const [requestPreviews, setRequestPreviews] = useState<Record<number, string>>({});
  const [openedRequest, setOpenedRequest] = useState<number | null>(null);
  const [requestMessages, setRequestMessages] = useState<Message[] | null>(null);
  const [requestError, setRequestError] = useState(false);
  const requestRefresh = useRef(0);

  const loadMessageRequests = useCallback(async () => {
    const generation = ++requestRefresh.current;
    try {
      const response = await fetch('/api/message-requests', { credentials: 'include' });
      if (!response.ok) throw new Error('Could not load requests');
      const data = await response.json() as { requests: MsgRequest[] };
      if (generation !== requestRefresh.current) return;
      setMsgRequests(data.requests);
      setMsgRequestsLoaded(true);
      setRequestError(false);
    } catch {
      if (generation === requestRefresh.current) setRequestError(true);
    }
  }, []);

  useEffect(() => {
    if (!myId || !visible) return;
    void loadMessageRequests();
    const interval = setInterval(() => void loadMessageRequests(), connected ? 120000 : 30000);
    return () => {
      clearInterval(interval);
      ++requestRefresh.current;
    };
  }, [myId, visible, connected, loadMessageRequests]);

  const [inboxPreviews, setInboxPreviews] = useState<Record<number, string>>({});

  // Keys arrive with each inbox page. Never issue a key request per row.
  useEffect(() => {
    if (!keyReady) return;
    let current = true;
    async function preview(key: string | null | undefined, encrypted?: { ciphertext: string; iv: string } | null) {
      if (key && encrypted?.ciphertext) {
        try { return (await decryptMessage(encrypted.ciphertext, encrypted.iv, key, myId)) || 'Encrypted message'; }
        catch { /* Keep the placeholder if the message is unavailable on this device. */ }
      }
      return 'Encrypted message';
    }
    void Promise.all(msgRequests.map(async r => [r.id, await preview(r.requesterPublicKey, r.latest)] as const))
      .then(entries => { if (current) setRequestPreviews(Object.fromEntries(entries)); });
    void Promise.all(conversations.map(async c => [
      c.id, await preview(c.otherUser?.publicKey, c.lastMessage?.systemMessage ? null : c.lastMessage),
    ] as const)).then(entries => { if (current) setInboxPreviews(Object.fromEntries(entries)); });
    return () => { current = false; };
  }, [conversations, msgRequests, keyReady, myId]);

  useEffect(() => {
    setRequestMessages(null);
    if (openedRequest === null) return;
    const request = msgRequests.find(item => item.id === openedRequest);
    if (!request) return;
    const controller = new AbortController();
    void (async () => {
      const [thread, keys] = await Promise.all([
        fetch(`/api/conversations/${request.conversationId}/messages${directConversationId === request.conversationId && directMessageId ? `?target=${directMessageId}` : ''}`, { credentials: 'include', signal: controller.signal }),
        fetch(`/api/keys?userId=${encodeURIComponent(request.requesterId)}`, { credentials: 'include', signal: controller.signal }),
      ]);
      if (!thread.ok) {
        if ([403, 404].includes(thread.status)) setMessageLinkError('This message is no longer available.');
        throw new Error('Could not read request');
      }
      const data = await thread.json() as Message[] | { messages: Message[] };
      const key = keys.ok ? (await keys.json()).publicKey as string | undefined : undefined;
      const rows = await decryptAll(Array.isArray(data) ? data : data.messages, key ?? null);
      if (!controller.signal.aborted) setRequestMessages(rows);
    })().catch(() => { if (!controller.signal.aborted) setRequestError(true); });
    return () => controller.abort();
    // A background refresh should not reopen the same request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedRequest, keyReady, directConversationId, directMessageId]);

  // ── Accept / decline a message request (mobile + desktop shared handler) ──
  async function handleMsgRequest(reqId: number, action: 'accept' | 'decline') {
    if (requestActionId) return;
    setRequestActionId(reqId);
    setActionError('');
    try {
      const r = await fetch(`/api/message-requests/${reqId}/${action}`, {
        method: 'POST',
        credentials: 'include',
      });
      if (r.ok) {
        ++requestRefresh.current;
        setMsgRequests(prev => prev.filter(x => x.id !== reqId));
        setOpenedRequest(null);
        inboxChanged();
        if (action === 'accept') {
          setInboxFilter('all');
          setFolder('inbox');
          // Refresh inbox so the newly-accepted conversation appears immediately
          await loadConversations(false);
        }
      } else {
        setActionError('Could not update the request. Please try again.');
        await loadMessageRequests();
      }
    } catch { setActionError('Could not update the request. Please try again.'); }
    finally { setRequestActionId(null); }
  }

  async function blockUserFromConversation(userId: string) {
    if (!window.confirm('Block this member? This will remove your Coven connection and prevent direct contact.')) return;
    setActionError('');
    try {
      const res = await fetch('/api/community/blocks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ userId }),
      });
      if (!res.ok || (await res.json()).blocked !== true) throw new Error();
      notifyPeerSafety({ userId, action: 'block' });
    } catch {
      setActionError('Block could not be confirmed. Please try again.');
    }
  }

  function openReport(id: number) {
    setReportReason('');
    setReportDetails('');
    setReportError('');
    setReportDone(false);
    setReportingMsgId(id);
  }

  async function submitMessageReport() {
    if (!reportingMsgId || !reportReason || reportSubmitting) return;
    setReportSubmitting(true);
    setReportError('');
    try {
      const result = await fetch(`/api/messages/${reportingMsgId}/report`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      if (!result.ok || (await result.json()).ok !== true) throw new Error();
      setReportDone(true);
    } catch {
      setReportError('Could not submit the report. Your notes are here so you can try again.');
    } finally { setReportSubmitting(false); }
  }

  async function leaveGroup(groupId: number) {
    if (!window.confirm('Leave this group? You will no longer receive messages.')) return;
    const res = await fetch(`/api/groups/${groupId}/leave`, { method: 'POST', credentials: 'include' }).catch(() => null);
    if (!res?.ok) { setActionError('Could not leave this group. Please try again.'); return; }
    setGroups(prev => prev.filter(g => g.id !== groupId));
    if (activeGroupIdRef.current === groupId) closeThread();
    inboxChanged();
  }

  // ── New group member search ────────────────────────────────────────────────
  useEffect(() => {
    setNewGroupMemberResults([]);
    setGroupSearchStatus('idle');
    if (!showCreateGroup || newGroupMemberSearch.trim().replace(/^@/, '').length < 2) return;
    setGroupSearchStatus('loading');
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(newGroupMemberSearch)}&purpose=group`, {
          credentials: 'include', signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const data = await res.json() as { users: OtherUser[] };
        if (controller.signal.aborted) return;
        const matches = data.users.filter(u => !newGroupMemberIds.includes(u.id));
        setNewGroupMemberResults(matches);
        setGroupSearchStatus(matches.length ? 'idle' : 'empty');
      } catch {
        if (!controller.signal.aborted) setGroupSearchStatus('error');
      }
    }, 300);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [newGroupMemberSearch, showCreateGroup, newGroupMemberIds, safetyVersion]);

  // ── Compose: search users ─────────────────────────────────────────────────
  useEffect(() => {
    setComposeResults([]);
    if (!showCompose || composeQuery.trim().replace(/^@/, '').length < 2) { setComposeSearching(false); return; }
    const controller = new AbortController();
    setComposeSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(composeQuery)}`, { credentials: 'include', signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = await res.json() as { users: OtherUser[] };
        if (!controller.signal.aborted) setComposeResults(data.users);
      } catch {
        if (!controller.signal.aborted) setComposeError('Could not search members. Please try again.');
      } finally {
        if (!controller.signal.aborted) setComposeSearching(false);
      }
    }, 300);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [composeQuery, showCompose, safetyVersion]);

  async function startConversationWith(recipient: OtherUser) {
    if (composeStarting) return;
    const generation = threadOpenGeneration.current;
    setComposeError('');
    setComposeStarting(recipient.id);
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ recipientId: recipient.id }),
      });
      if (!res.ok) {
        const result = await res.json().catch(() => null);
        setComposeError(typeof result?.error === 'string' ? result.error : 'Couldn’t open this conversation. Try another member.');
        return;
      }
      const { id } = await res.json() as { id: number };
      if (threadOpenGeneration.current !== generation) return;
      setInboxFilter('all');
      void loadConversations();
      void openConversation(id, recipient, sharingPost ? new URL('/community/post/' + sharePost, window.location.origin).href : '');
      clearShare();
      setShowCompose(false);
      setComposeQuery('');
      setComposeResults([]);
    } catch {
      setComposeError('Couldn’t connect. Please try again.');
    } finally {
      setComposeStarting(null);
    }
  }

  // ── PWA install prompt — handled by shared InstallBanner component ─────────

  async function sendTestNotification() {
    setTestNotifStatus('sending');
    try {
      const res = await fetch('/api/push/test', { method: 'POST', credentials: 'include' });
      if (res.status === 409) { setTestNotifStatus('unregistered'); return; }
      setTestNotifStatus(res.ok ? 'sent' : res.status === 503 ? 'unavailable' : 'error');
    } catch {
      setTestNotifStatus('error');
    }
    setTimeout(() => setTestNotifStatus('idle'), 4000);
  }


  // ── Key setup ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!myId) return;
    let current = true;
    setKeyReady(false);
    void ensureMessagingKeys(myId).then(() => {
      if (!current) return;
      setKeyReady(true);
      setKeyError(null);
    }).catch(error => { if (current) setKeyError(error); });
    return () => { current = false; };
  }, [myId, keyRefresh]);

  // Recover an already open thread as soon as this device gains its key.
  useEffect(() => {
    if (!keyReady || !activeConvId || loadingMsgs) return;
    if (keyRefresh > 0 || messages.some(row => row.plaintext === '🔒 Encrypted')) {
      void loadFolder(folder, activeConvId, otherUserPublicKey, messageTargetRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyReady, keyRefresh]);

  // ── Load conversations ────────────────────────────────────────────────────

  const inboxLoadGeneration = useRef(0);
  const [hasMoreChats, setHasMoreChats] = useState(false);
  const loadedChatCount = useRef(50);
  const loadConversations = useCallback(async (isInitialLoad = false, more = false) => {
    const generation = ++inboxLoadGeneration.current;
    try {
      const convList: ConversationSummary[] = [];
      const limit = 50;
      const wanted = loadedChatCount.current + (more ? limit : 0);
      let hasMore = false;
      for (let offset = 0; ; offset += limit) {
        if (!mounted.current || generation !== inboxLoadGeneration.current) return;
        const res = await fetch(`/api/conversations?tab=chats&limit=${limit}&offset=${offset}`, { credentials: 'include' });
        if (!res.ok) throw new Error('Could not load conversations');
        const data = await res.json() as { conversations: ConversationSummary[]; hasMore?: boolean } | ConversationSummary[];
        const page = Array.isArray(data) ? data : data.conversations;
        if (!Array.isArray(page)) throw new Error('Invalid conversation list');
        for (const conversation of page) {
          if (!conversation || !Number.isSafeInteger(Number(conversation.id)) || Number(conversation.id) <= 0) continue;
          convList.push({
            ...conversation,
            id: Number(conversation.id),
            unreadCount: Number(conversation.unreadCount) || 0,
            isArchived: inboxFlag(conversation.isArchived),
            isPinned: inboxFlag(conversation.isPinned),
            isMuted: inboxFlag(conversation.isMuted),
            isStarred: inboxFlag(conversation.isStarred),
            isHidden: inboxFlag(conversation.isHidden),
          });
        }
        hasMore = !Array.isArray(data) && !!data.hasMore;
        if (!hasMore || offset + limit >= wanted) break;
      }
      if (directConversationId && hasMore && !convList.some(c => c.id === directConversationId)) {
        const targeted = await fetch('/api/conversations?conversation=' + directConversationId, { credentials: 'include' });
        if (targeted.ok) {
          const match = (await targeted.json()).conversations?.find((c: ConversationSummary) => c.id === directConversationId);
          if (match) convList.push(match);
        }
      }
      if (generation !== inboxLoadGeneration.current) return;
      loadedChatCount.current = wanted;
      setHasMoreChats(hasMore);
      setIsOffline(false);
      setConversations([...new Map(convList.map(conversation => [conversation.id, conversation])).values()]);
      setConvLoadError(false);

      // Batch-fetch presence for all other participants
      const otherIds = convList
        .map(c => c.otherUser?.id)
        .filter((id): id is string => !!id);
      const uniqueIds = [...new Set(otherIds)].slice(0, 100);
      if (uniqueIds.length > 0) {
        try {
          const presRes = await fetch('/api/presence/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ userIds: uniqueIds }),
          });
          if (presRes.ok) {
            const presData = await presRes.json() as { presence: Record<string, { online: boolean; lastSeen: string | null }> };
            if (generation === inboxLoadGeneration.current) setBatchPresence(presData.presence ?? {});
          }
        } catch { /* non-fatal — OnlineDot falls back to individual polling */ }
      }
    } catch {
      if (generation === inboxLoadGeneration.current) {
        if (isInitialLoad) setConvLoadError(true);
        else setActionError('Could not refresh your inbox. Please try again.');
      }
    } finally {
      if (generation === inboxLoadGeneration.current) setLoadingConvs(false);
    }
  }, [directConversationId]);

  useEffect(() => {
    if (!myId || !visible) return;
    void loadConversations(true);
    const handleOnline = () => {
      setIsOffline(false);
      void loadConversations(true);
    };
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const interval = setInterval(() => { void loadConversations(false); }, connected ? 120000 : 30000);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [myId, visible, connected, loadConversations]);

  // Invalidate in-flight lists before they can put a hidden peer back on screen.
  // A one-way hide never closes or erases a private conversation.
  useEffect(() => {
    if (!myId) return;
    function onSafety(event: Event) {
      const { userId, action } = (event as CustomEvent<PeerAction>).detail;
      ++safetyGeneration.current;
      setSafetyVersion(version => version + 1);
      if (action === 'block' || action === 'hide') {
        setGroupMessages(prev => prev.filter(message => message.senderId !== userId));
        setGroupMembers(prev => prev.filter(member => member.userId !== userId));
        setGroups(prev => prev.map(group => group.lastMessage?.senderId === userId || !group.lastMessage?.senderId
          ? { ...group, lastMessage: null } : group));
        setComposeResults(prev => prev.filter(member => member.id !== userId));
        setNewGroupMemberResults(prev => prev.filter(member => member.id !== userId));
        setNewGroupMemberIds(prev => prev.filter(id => id !== userId));
        setPickedMembers(prev => prev.filter(member => member.id !== userId));
      }
      if (action === 'block') {
        setConversations(prev => prev.filter(c => c.otherUser?.id !== userId));
        setMsgRequests(prev => prev.filter(r => r.requesterId !== userId));
        setFriends(prev => prev.filter(u => u.id !== userId));
        setGroupInvitations(prev => prev.filter(invite => invite.inviterId !== userId));
        if (activeOtherUser?.id === userId && activeConvIdRef.current === activeConvId) closeThread();
      }
      if (activeGroupIdRef.current) void loadGroupThread(activeGroupIdRef.current, 'open');
      void loadGroups();
      void loadGroupInvitations();
      void loadConversations();
      void loadMessageRequests();
      inboxChanged();
    }
    window.addEventListener('spellful:peer-safety', onSafety);
    return () => window.removeEventListener('spellful:peer-safety', onSafety);
  }, [myId, activeOtherUser, activeConvId, loadGroups, loadConversations, loadMessageRequests]);

  // ── Handle ?with=username deep-link ──────────────────────────────────────

  useEffect(() => {
    if (!myId || invalidMessageLink || directConversationId) return;
    if (directGroupId) {
      setInboxFilter('groups');
      void openGroupThread(directGroupId);
    } else if (searchParams.get('folder') === 'requests') {
      closeThread();
      setInboxFilter('requests');
      setOpenedRequest(null);
    }
    // The URL selects the initial view only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId, searchParams, directConversationId, directGroupId, invalidMessageLink]);

  useEffect(() => {
    const withUsername = searchParams.get('with')?.trim();
    if (!withUsername || invalidMessageLink || directConversationId || directGroupId || !myId || !keyReady) return;
    const controller = new AbortController();
    const generation = threadOpenGeneration.current;
    const current = () => !controller.signal.aborted && generation === threadOpenGeneration.current;
    void (async () => {
      const profileRes = await fetch('/api/profile/' + encodeURIComponent(withUsername), { credentials: 'include', signal: controller.signal });
      if (!profileRes.ok) throw new Error();
      const result = await profileRes.json() as OtherUser & { profile?: OtherUser };
      const profile = result.profile ?? result;
      if (!profile.id) throw new Error();
      if (!current()) return;
      const convRes = await fetch('/api/conversations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', signal: controller.signal,
        body: JSON.stringify({ recipientId: profile.id }),
      });
      if (!convRes.ok) throw new Error();
      const { id } = await convRes.json() as { id: number };
      if (!current()) return;
      void loadConversations();
      void openConversation(id, profile);
    })().catch(() => { if (current()) setActionError('Could not start a conversation with this member.'); });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, myId, keyReady, invalidMessageLink, directConversationId, directGroupId]);

  // Activity opens an existing conversation, never creates a different one.
  useEffect(() => {
    if (!myId) return;
    if (invalidMessageLink) {
      closeThread();
      setMessageLinkError('This message link is invalid.');
      return;
    }
    if (!directConversationId || !keyReady || loadingConvs || convLoadError) return;
    const key = `${myId}:${directConversationId}:${directMessageId ?? ''}`;
    if (openedDirectLink.current === key) return;
    const conversation = conversations.find(item => item.id === directConversationId);
    const request = msgRequests.find(item => item.conversationId === directConversationId);
    if (!conversation && !request && !msgRequestsLoaded) return;
    openedDirectLink.current = key;
    setMessageLinkError(null);
    setShowCompose(false);
    setActiveGroupId(null);
    focusedTarget.current = null;
    if (request) {
      closeThread();
      setInboxFilter('requests');
      setMobileView('list');
      setOpenedRequest(request.id);
      setViewingMessageId(directMessageId);
      messageTargetRef.current = directMessageId;
    } else if (conversation?.otherUser) {
      setInboxFilter('all');
      void openConversation(conversation.id, conversation.otherUser, '', directMessageId);
    } else {
      closeThread();
      setMessageLinkError('This conversation is no longer available.');
    }
    // Opening is keyed to the URL; polling must not reset the reading position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId, directConversationId, directMessageId, invalidMessageLink, keyReady, loadingConvs, convLoadError, conversations, msgRequests, msgRequestsLoaded]);

  useEffect(() => {
    const target = viewingMessageId;
    if (!target || loadingMsgs || focusedTarget.current === target) return;
    const loaded = messages.some(message => message.id === target) || requestMessages?.some(message => message.id === target);
    if (!loaded) return;
    focusedTarget.current = target;
    scrollToMessage(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, requestMessages, loadingMsgs, viewingMessageId]);

  // ── Decrypt helper ────────────────────────────────────────────────────────

  async function decryptAll(raw: Message[], theirKey: string | null): Promise<Message[]> {
    return Promise.all(raw.map(async (m) => {
      // System messages are stored as plaintext — skip decryption
      if (m.systemMessage) return { ...m, plaintext: m.systemMessage };
      // Pre-key plaintext: sender had no recipient key, stored as base64 with iv='plain'
      if (m.iv === 'plain') {
        try {
          return { ...m, plaintext: decodeURIComponent(escape(atob(m.ciphertext))) };
        } catch {
          return { ...m, plaintext: m.ciphertext };
        }
      }
      if (!theirKey) return { ...m, plaintext: '🔒 Encrypted' };
      const pt = await decryptMessage(m.ciphertext, m.iv, theirKey, myId);
      return { ...m, plaintext: pt ?? '🔒 Encrypted' };
    }));
  }

  // ── Open a conversation ───────────────────────────────────────────────────

  async function openConversation(convId: number, other: OtherUser, initialDraft = '', targetId: number | null = null) {
    if (!keyReady && keyError) {
      setActionError('Link this device before opening private conversations.');
      return;
    }
    pendingDraft.current?.();
    closeThread();
    const generation = ++threadOpenGeneration.current;
    ++folderLoadGeneration.current;
    activeConvIdRef.current = convId;
    messageTargetRef.current = targetId;
    setViewingMessageId(targetId);
    focusedTarget.current = null;
    setMessageLinkError(null);
    setActionError('');
    setLoadingOlder(false);
    setOtherUserPublicKey(null);
    setActiveConvId(convId);
    setActiveOtherUser(other);
    setMobileView('thread');
    // If the other user has no username yet, try to resolve it by ID so the
    // thread header link works as soon as they set one.
    if (!other.username && other.id) {
      fetch(`/api/users/${other.id}`, { credentials: 'include' })
        .then(r => r.ok ? r.json() as Promise<{ username: string | null; name: string | null; image: string | null }> : null)
        .then(data => {
          if (data?.username && generation === threadOpenGeneration.current) {
            setActiveOtherUser(prev => prev ? { ...prev, username: data.username } : prev);
          }
        })
        .catch(() => { /* non-fatal */ });
    }
    setLoadingMsgs(true);
    setMessages([]);
    setDraft(initialDraft);
    setFolder('inbox');
    setOtherIsTyping(false);
    setLastReadMsgId(null);
    setHasMoreMessages(false);
    // Reset Phase 3 state
    setReplyTo(null);
    setEditingMsg(null);
    setReactionPickerMsgId(null);
    // Reset Phase 5 state
    setShowSearch(false);

    const [keyRes, wallpaperRes, covenRes] = await Promise.all([
      fetch(`/api/keys?userId=${encodeURIComponent(other.id)}`, { credentials: 'include' }).catch(() => null),
      fetch(`/api/conversations/${convId}/wallpaper`, { credentials: 'include' }).catch(() => null),
      fetch(`/api/coven/status/${other.id}`, { credentials: 'include' }).catch(() => null),
    ]);
    if (activeConvIdRef.current !== convId || generation !== threadOpenGeneration.current) return;
    const theirKey = keyRes?.ok ? ((await keyRes.json() as { publicKey?: string }).publicKey ?? null) : null;
    if (activeConvIdRef.current !== convId || generation !== threadOpenGeneration.current) return;
    setOtherUserPublicKey(theirKey);
    if (wallpaperRes?.ok) {
      const wp = await wallpaperRes.json() as WallpaperPrefs;
      if (generation !== threadOpenGeneration.current) return;
      setWallpaper(wp);
    } else {
      setWallpaper(defaultWallpaper);
    }
    if (covenRes?.ok) {
      const cs = await covenRes.json() as { status: CovenStatus; connectionId: number | null };
      if (generation !== threadOpenGeneration.current) return;
      setCovenStatus(cs.status);
      setCovenConnectionId(cs.connectionId);
      setIsCoven(cs.status === 'accepted');
    } else {
      setCovenStatus(null);
      setCovenConnectionId(null);
      setIsCoven(false);
    }

    if (activeConvIdRef.current !== convId || generation !== threadOpenGeneration.current) return;
    await loadFolder('inbox', convId, theirKey, targetId);


  }

  // Check again after the recipient has signed in and registered a key.
  async function refreshOtherUserKey() {
    if (otherUserPublicKey || !activeOtherUser) return; // already have it
    try {
      const res = await fetch(`/api/keys?userId=${encodeURIComponent(activeOtherUser.id)}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json() as { publicKey?: string };
        const key = data.publicKey;
        if (key && activeConvIdRef.current === activeConvId) {
          setOtherUserPublicKey(key);
          const unavailable = messages.filter(message => message.plaintext === '🔒 Encrypted');
          if (unavailable.length) {
            const decrypted = await decryptAll(unavailable, key);
            if (activeConvIdRef.current !== activeConvId) return;
            const byId = new Map(decrypted.map(message => [message.id, message.plaintext]));
            setMessages(latest => latest.map(message =>
              message.plaintext === '🔒 Encrypted' && byId.has(message.id)
                ? { ...message, plaintext: byId.get(message.id) }
                : message,
            ));
          }
        }
      }
    } catch { /* non-fatal */ }
  }

  // ── Coven action handler ─────────────────────────────────────────────────
  async function handleCovenAction(action: 'send' | 'accept' | 'decline') {
    if (!activeOtherUser) return;
    if (action === 'send') {
      const res = await fetch('/api/coven/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ receiverId: activeOtherUser.id }),
      });
      if (res.ok) {
        setCovenStatus('pending_sent');
      }
    } else if ((action === 'accept' || action === 'decline') && covenConnectionId !== null) {
      const res = await fetch('/api/coven/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ connectionId: covenConnectionId, action }),
      });
      if (res.ok) {
        if (action === 'accept') {
          feel('invite');
          setCovenStatus('accepted');
          setIsCoven(true);
        } else {
          setCovenStatus('declined');
        }
      }
    }
  }

  // ── Phase 5: scroll to a message by id ───────────────────────────────────
  function scrollToMessage(messageId: number) {
    setShowSearch(false);
    // Give the panel time to close, then scroll the element into view
    setTimeout(() => {
      // A request preview can also contain the target message.
      const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[data-message-id="${messageId}"]`));
      const el = candidates.find(node => node.getClientRects().length > 0) ?? candidates[0];
      if (el) {
        el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        el.focus({ preventScroll: true });
        el.classList.add('msg-highlight');
        setTimeout(() => el.classList.remove('msg-highlight'), 1800);
      }
    }, 120);
  }

  // ── Load folder messages ──────────────────────────────────────────────────

  async function loadFolder(f: Folder, convId: number, theirKey: string | null, targetId: number | null = null, background = false) {
    if (background && (loadingMsgs || loadingOlder || threadLoadError)) return;
    const generation = background ? folderLoadGeneration.current : ++folderLoadGeneration.current;
    const refresh = ++backgroundGeneration.current;
    const isCurrent = () => activeConvIdRef.current === convId
      && generation === folderLoadGeneration.current && messageTargetRef.current === targetId
      && (!background || refresh === backgroundGeneration.current);
    if (!background) {
      setMessageLinkError(null);
      setLoadingMsgs(true);
      setThreadLoadError(false);
    }
    try {
      const url = `/api/conversations/${convId}/messages` + folderQuery(f, undefined, targetId);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        if (isCurrent() && [403, 404].includes(res.status)) {
          setThreadLoadError(true);
          setMessages([]);
          setMessageLinkError(targetId ? 'This message is no longer available.' : 'This conversation is no longer available.');
        }
        throw new Error('Conversation request failed');
      }
      const responseData = await res.json() as { messages?: Message[]; hasMore?: boolean; oldestId?: number | null } | Message[];
      // Handle both old array format and new { messages, hasMore, oldestId } format
      let raw = Array.isArray(responseData) ? responseData : (responseData.messages ?? []);
      let hasMore = !Array.isArray(responseData) ? (responseData.hasMore ?? false) : false;
      // Reconcile previously loaded pages as well as new arrivals. A since-ID
      // query alone cannot reflect edits, removals or changes to reactions.
      const previousOldest = messages[0]?.id;
      const pages = Math.ceil(messages.length / 50);
      for (let page = 1; background && isCurrent() && hasMore && page < pages
        && previousOldest && raw[0]?.id > previousOldest; page++) {
        const earlier = await fetch(`/api/conversations/${convId}/messages` + folderQuery(f, raw[0].id), { credentials: 'include' });
        if (!earlier.ok) throw new Error('Unable to refresh older messages');
        const data = await earlier.json() as { messages: Message[]; hasMore?: boolean };
        if (!data.messages.length || data.messages[0].id >= raw[0].id) break;
        raw = data.messages.concat(raw);
        hasMore = !!data.hasMore;
      }
      if (!isCurrent()) return;
      if (targetId && !raw.some(message => message.id === targetId && !message.deletedAt)) {
        if (isCurrent()) {
          setMessages([]);
          setMessageLinkError('This message is no longer available.');
        }
        return;
      }
      const decrypted = await decryptAll(raw, theirKey);
      if (!isCurrent()) return;
      setMessages(current => background && current !== messages ? current : decrypted);
      setHasMoreMessages(hasMore);
      setOldestMsgId(decrypted[0]?.id ?? null);
      if (!background) setAtBottom(!targetId);
    } catch {
      if (isCurrent() && !background) setThreadLoadError(true);
    } finally {
      if (isCurrent() && !background) setLoadingMsgs(false);
    }
  }

  function refreshThread() {
    if (activeGroupId) void loadGroupThread(activeGroupId, 'refresh');
    else if (activeConvId) {
      void loadFolder(folder, activeConvId, otherUserPublicKey, messageTargetRef.current, true);
      void refreshIndicator('receipts');
    }
  }


  // ── Load older messages (pagination) ─────────────────────────────────────
  async function loadOlderMessages() {
    if (!activeConvId || !hasMoreMessages || loadingOlder || !oldestMsgId) return;
    const generation = folderLoadGeneration.current;
    ++backgroundGeneration.current;
    setLoadingOlder(true);
    try {
      const url = `/api/conversations/${activeConvId}/messages` + folderQuery(folder, oldestMsgId);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) throw new Error();
      const responseData = await res.json() as { messages?: Message[]; hasMore?: boolean; oldestId?: number | null } | Message[];
      const raw = Array.isArray(responseData) ? responseData : (responseData.messages ?? []);
      const hasMore = !Array.isArray(responseData) ? (responseData.hasMore ?? false) : false;
      const decrypted = await decryptAll(raw, otherUserPublicKey);
      if (generation !== folderLoadGeneration.current || activeConvIdRef.current !== activeConvId) return;
      const list = mobileMessageList.current;
      const height = list?.scrollHeight ?? 0;
      setMessages(prev => mergeMessages(decrypted, prev));
      setHasMoreMessages(hasMore);
      if (decrypted.length) setOldestMsgId(decrypted[0].id);
      requestAnimationFrame(() => {
        if (list && generation === folderLoadGeneration.current) list.scrollTop += list.scrollHeight - height;
      });
    } catch {
      if (generation === folderLoadGeneration.current) setActionError('Could not load older messages. Try again.');
    } finally {
      if (generation === folderLoadGeneration.current) setLoadingOlder(false);
    }
  }

  // ── Switch folder ─────────────────────────────────────────────────────────

  async function switchFolder(f: Folder) {
    pendingDraft.current?.();
    setLoadingOlder(false);
    setOpenMenuId(null);
    setReactionPickerMsgId(null);
    setReplyTo(null);
    if (editingMsg) { setEditingMsg(null); setDraft(''); }
    messageTargetRef.current = null;
    setViewingMessageId(null);
    setFolder(f);
    if (activeConvId !== null) {
      await draftWrites.current;
      if (activeConvIdRef.current === activeConvId) await loadFolder(f, activeConvId, otherUserPublicKey);
    }
  }

  // ── Conversation-level state action (archive / star / pin / mute / delete-for-me) ──

  async function convStateAction(convId: number, patch: {
    isArchived?: boolean;
    isStarred?: boolean;
    isPinned?: boolean;
    isMuted?: boolean;
    isHidden?: boolean;
  }) {
    setConvMenuId(null);
    try {
      const res = await fetch(`/api/conversations/${convId}/state`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error();
      ++inboxLoadGeneration.current;
      inboxChanged();
      // Optimistically update local state
      setConversations(prev => prev
        .map(c => c.id === convId ? { ...c, ...patch } : c)
        .filter(c => !c.isHidden) // remove delete-for-me immediately
      );
    } catch { setActionError('Could not change this conversation. Please try again.'); }
  }

  const activeConvIdRef = useRef(activeConvId);
  activeConvIdRef.current = activeConvId;
  const activeGroupIdRef = useRef(activeGroupId);
  activeGroupIdRef.current = activeGroupId;
  const typingReset = useRef<ReturnType<typeof setTimeout> | null>(null);
  const summaryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftText = useRef(draft);
  draftText.current = draft;
  const newestId = messages.at(-1)?.id;
  const newestGroupId = groupMessages.at(-1)?.id;

  function onScroll() {
    const list = mobileMessageList.current;
    if (list) setAtBottom(list.scrollHeight - list.scrollTop - list.clientHeight < 36);
  }

  // Read only after the latest page is displayed. Loading old context, drafts,
  // request previews or a hidden tab must never send receipts.
  useEffect(() => {
    if (!visible || mobileView !== 'thread' || !atBottom || viewingMessageId || folder !== 'inbox'
      || loadingMsgs || threadLoadError || loadingGroupMsgs || showPrivacySettings || showBlockedMembers
      || reportingMsgId !== null || showSearch || showCompose || showCreateGroup || showGroupInvitations) return;
    const throughId = activeGroupId ? newestGroupId : newestId;
    if (!throughId || (!activeGroupId && !activeConvId)) return;
    if (!activeGroupId && messages.some(m => m.senderId !== myId && !m.deletedAt && m.plaintext === '🔒 Encrypted')) return;
    const path = activeGroupId ? '/api/groups/' + activeGroupId : '/api/conversations/' + activeConvId;
    if ((readThrough.current.get(path) ?? 0) >= throughId) return;
    const generation = threadOpenGeneration.current;
    const timer = setTimeout(async () => {
      if (generation !== threadOpenGeneration.current || document.visibilityState !== 'visible') return;
      try {
        const response = await fetch(path + '/read', {
          method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ throughId }),
        });
        if (!response.ok || (await response.json()).ok !== true || !mounted.current) return;
        readThrough.current.set(path, Math.max(readThrough.current.get(path) ?? 0, throughId));
        inboxChanged();
        if (activeGroupId) void loadGroups();
        else void loadConversations();
      } catch { /* Keep the unread badge if the read could not be confirmed. */ }
    }, 350);
    return () => clearTimeout(timer);
  }, [visible, mobileView, atBottom, viewingMessageId, folder, loadingMsgs, threadLoadError, loadingGroupMsgs,
    activeGroupId, activeConvId, newestGroupId, newestId, messages, myId, loadGroups, loadConversations,
    showPrivacySettings, showBlockedMembers, reportingMsgId, showSearch, showCompose, showCreateGroup, showGroupInvitations]);

  useEffect(() => {
    if (viewingMessageId || !atBottom || !newestId) return;
    const list = mobileMessageList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [newestId, atBottom, viewingMessageId, mobile]);

  useEffect(() => () => {
    if (typingReset.current) clearTimeout(typingReset.current);
    if (summaryTimer.current) clearTimeout(summaryTimer.current);
  }, []);

  function queueRefresh() {
    if (!visible || summaryTimer.current) return;
    summaryTimer.current = setTimeout(() => {
      summaryTimer.current = null;
      void loadConversations();
      void loadMessageRequests();
    }, 300);
  }

  // All incremental reads share one cursor and reject late responses from a
  // previous conversation, folder or device session.
  async function catchUp() {
    if (!visible || !activeConvId || folder !== 'inbox' || viewingMessageId || loadingMsgs || threadLoadError) return;
    const generation = folderLoadGeneration.current;
    const current = () => generation === folderLoadGeneration.current && activeConvIdRef.current === activeConvId;
    let after = newestId ?? 0;
    try {
      while (current()) {
        const res = await fetch(`/api/conversations/${activeConvId}/messages/since?afterId=${after}`, { credentials: 'include' });
        if (!res.ok) {
          if (current() && [403, 404].includes(res.status)) closeThread();
          return;
        }
        const rows = await res.json() as Message[];
        if (!current() || !rows.length) return;
        const incoming = await decryptAll(rows, otherUserPublicKey);
        if (!current()) return;
        setMessages(prev => mergeMessages(prev, incoming));
        const next = rows.at(-1)?.id;
        if (!next || next <= after || rows.length < 100) return;
        after = next;
      }
    } catch { /* The visibility and reconnect handlers retry failed reads. */ }
  }

  async function refreshIndicator(kind: 'typing' | 'receipts') {
    if (!activeConvId || folder !== 'inbox' || !visible || viewingMessageId) return;
    const generation = folderLoadGeneration.current;
    try {
      const res = await fetch(`/api/conversations/${activeConvId}/${kind}`, { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      if (generation !== folderLoadGeneration.current || activeConvIdRef.current !== activeConvId) return;
      if (kind === 'typing') setOtherIsTyping(data.typing === true);
      else setLastReadMsgId(data.lastReadMessageId ?? null);
    } catch { /* Nonessential indicator. */ }
  }

  useMessengerSSE({
    enabled: !!myId, userId: myId,
    onConnect: () => {
      setConnected(true);
      setIsOffline(false);
      if (visible) refreshThread();
    },
    onDisconnect: () => setConnected(false),
    onEvent: event => {
      if (!visible) return;
      const p = event.payload;
      const current = !!activeConvId && p?.conversationId === activeConvId;
      switch (event.type) {
        case 'new_message':
          queueRefresh();
          if (current) void catchUp();
          break;
        case 'message_update':
          queueRefresh();
          if (!current || !activeConvId) return;
          if (p?.action === 'clear' || p?.action === 'block') closeThread();
          else if (p?.action === 'hide' || p?.action === 'trash') {
            setMessages(prev => prev.filter(m => m.id !== p.messageId));
          } else if (p?.action === 'delete') {
            setMessages(prev => prev.map(m => m.id === p.messageId
              ? { ...m, deletedAt: new Date().toISOString(), ciphertext: '', iv: '', plaintext: undefined, systemMessage: null } : m));
          } else if (p?.messageId && messages.some(m => m.id === p.messageId)) {
            refreshThread();
          }
          break;
        case 'group_message':
          if (p?.groupId && p.groupId === activeGroupId) void loadGroupThread(p.groupId, 'refresh');
          void loadGroups();
          break;
        case 'typing':
          if (current && folder === 'inbox') {
            setOtherIsTyping(true);
            if (typingReset.current) clearTimeout(typingReset.current);
            typingReset.current = setTimeout(() => setOtherIsTyping(false), 4000);
          }
          break;
        case 'read_receipt':
          if (current) void refreshIndicator('receipts');
          break;
        case 'presence_update':
          if (p?.userId) {
            const id = p.userId;
            setBatchPresence(prev => ({ ...prev, [id]: { online: !!p.online, lastSeen: null } }));
          }
          break;
        case 'request_update':
          queueRefresh();
          break;
      }
    },
  });

  // Reconcile missed changes on reconnect, foreground and slow sweeps.
  const wasVisible = useRef(visible);
  React.useLayoutEffect(() => {
    const resumed = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!visible || !myId || (!activeConvId && !activeGroupId)) return;
    if (resumed) refreshThread();
    const interval = setInterval(refreshThread, connected ? 90000 : 15000);
    const typing = !connected && activeConvId && folder === 'inbox' && !viewingMessageId
      ? setInterval(() => void refreshIndicator('typing'), 5000) : null;
    window.addEventListener('online', refreshThread);
    return () => {
      clearInterval(interval);
      if (typing) clearInterval(typing);
      window.removeEventListener('online', refreshThread);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, myId, activeConvId, activeGroupId, connected, folder, messages, viewingMessageId,
    loadingMsgs, loadingOlder, threadLoadError, otherUserPublicKey]);

  useEffect(() => {
    if (!visible || !draft.trim() || !activeConvId || folder !== 'inbox' || editingMsg || !keyReady) return;
    const now = Date.now();
    if (lastTyping.current.id === activeConvId && now - lastTyping.current.time < 3000) return;
    lastTyping.current = { id: activeConvId, time: now };
    void fetch(`/api/conversations/${activeConvId}/typing`, { method: 'POST', credentials: 'include' }).catch(() => {});
  }, [draft, activeConvId, folder, editingMsg, visible, keyReady]);

  // Serialise autosaves and wait for them before sending so a slow response
  // cannot revive a sent draft or erase a newer draft.
  useEffect(() => {
    if (!activeConvId || !otherUserPublicKey || !keyReady || editingMsg || sending || folder !== 'inbox') return;
    // An empty composer on reopening a thread is not an instruction to
    // erase a previously saved draft. Only explicit edits may clear one.
    if (!draftChanged.current) return;
    const save = () => {
      if (pendingDraft.current !== save) return;
      pendingDraft.current = null;
      clearTimeout(timer);
      draftChanged.current = false;
      const generation = threadOpenGeneration.current;
      draftWrites.current = draftWrites.current.then(async () => {
        if (!mounted.current) return;
        const draftId = latestDraft.current.get(activeConvId);
        if (!draft.trim() && !draftId) return;
        const content = draft.trim()
          ? await encryptMessage(draft.trim(), otherUserPublicKey, myId)
          : { clearDraft: true, draftId };
        if (!mounted.current) return;
        const result = await fetch(`/api/conversations/${activeConvId}/messages`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
          body: JSON.stringify({ ...content, status: 'draft' }),
        });
        if (!result.ok) throw new Error();
        const body = await result.json();
        if (draft.trim() && Number.isSafeInteger(body.id) && body.id > 0) latestDraft.current.set(activeConvId, body.id);
        else if (!draft.trim() && body.cleared === true) latestDraft.current.delete(activeConvId);
        else throw new Error('Draft change was not confirmed');
      }).catch(() => {
        if (generation === threadOpenGeneration.current) setActionError('Could not save this draft.');
      });
    };
    const timer = setTimeout(save, 2000);
    pendingDraft.current = save;
    draftTimerRef.current = timer;
    return () => {
      clearTimeout(timer);
      if (pendingDraft.current === save) pendingDraft.current = null;
    };
  }, [draft, activeConvId, otherUserPublicKey, keyReady, editingMsg, sending, folder, myId]);


  // ── Send message ──────────────────────────────────────────────────────────

  async function handleSend() {
    if (editingMsg) { await submitEdit(); return; }
    if (!draft.trim() || !activeConvId || sending || folder !== 'inbox' || loadingMsgs || threadLoadError) return;
    if (!otherUserPublicKey || !keyReady) {
      setSendError('Private messaging is unavailable. Both members need to set up Messages.');
      void refreshOtherUserKey();
      if (!keyReady) setKeyRefresh(n => n + 1);
      return;
    }
    const generation = threadOpenGeneration.current;
    const current = () => generation === threadOpenGeneration.current && activeConvIdRef.current === activeConvId;
    const text = draft.trim();
    const replyToId = replyTo?.id;
    const pending = sendRetry.current;
    const key = pending?.conversationId === activeConvId && pending.text === text && pending.replyToId === replyToId
      ? pending.key : crypto.randomUUID();
    sendRetry.current = { conversationId: activeConvId, text, replyToId, key };
    setSending(true);
    setSendError(null);
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    pendingDraft.current = null;
    try {
      await draftWrites.current;
      const { ciphertext, iv } = await encryptMessage(text, otherUserPublicKey, myId);
      if (!current()) return;
      const draftId = latestDraft.current.get(activeConvId);
      const res = await fetch(`/api/conversations/${activeConvId}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ ciphertext, iv, idempotencyKey: key, replyToId, draftId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!current()) return;
      if (!res.ok || !Number.isSafeInteger(data.id) || data.id <= 0) {
        setSendError(data.error ?? 'Delivery could not be confirmed. Please try again.');
        return;
      }
      feel('message');
      sendRetry.current = null;
      if (draftId === latestDraft.current.get(activeConvId)) latestDraft.current.delete(activeConvId);
      if (draftText.current === draft) {
        draftChanged.current = false;
        setDraft('');
      }
      setReplyTo(null);
      if (messageTargetRef.current) {
        await switchFolder('inbox');
      } else if (folderAtRender.current === 'inbox') {
        setAtBottom(true);
        setMessages(prev => mergeMessages(prev, [{
          id: data.id, conversationId: activeConvId, senderId: myId, ciphertext, iv, status: 'sent',
          readAt: null, createdAt: data.createdAt ?? new Date().toISOString(), plaintext: text,
          replyToId: replyToId ?? null, reactions: [],
        }]));
      }
      void loadConversations();
    } catch {
      if (current()) setSendError('Could not confirm delivery. Try sending again.');
    } finally {
      if (current()) setSending(false);
    }
  }

  const folderAtRender = useRef(folder);
  folderAtRender.current = folder;

  async function changeMessage(msgId: number, patch: Record<string, unknown>) {
    const generation = folderLoadGeneration.current;
    setOpenMenuId(null);
    setActionError('');
    try {
      const response = await fetch('/api/messages/' + msgId, {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (result.ok !== true && !(Number.isSafeInteger(result.id) && result.id > 0)) throw new Error();
      if (generation !== folderLoadGeneration.current) return false;
      inboxChanged();
      void loadConversations();
      return true;
    } catch {
      if (generation === folderLoadGeneration.current) setActionError('Could not update the message. Please try again.');
      return false;
    }
  }

  async function updateMessageStatus(msgId: number, status: 'sent' | 'trashed' | 'restore') {
    if (status === 'sent' && !window.confirm('Send this saved draft to this member?')) return;
    const patch = status === 'restore' ? { restore: true } : { status };
    if (await changeMessage(msgId, patch)) {
      setMessages(prev => prev.filter(m => m.id !== msgId));
      if (activeConvId && latestDraft.current.get(activeConvId) === msgId) {
        latestDraft.current.delete(activeConvId);
        setDraft('');
      }
    }
  }

  async function softDeleteMessage(msgId: number) {
    if (!window.confirm('Delete this message for everyone?')) return;
    if (await changeMessage(msgId, { softDelete: true })) {
      setMessages(prev => prev.map(m => m.id === msgId
        ? { ...m, deletedAt: new Date().toISOString(), plaintext: undefined, ciphertext: '', iv: '' } : m));
    }
  }

  async function deleteForSelf(msgId: number) {
    if (await changeMessage(msgId, { deleteForMe: true })) {
      setMessages(prev => prev.filter(m => m.id !== msgId));
    }
  }

  async function deleteConversation(convId = activeConvId) {
    if (!convId) return;
    try {
      const res = await fetch(`/api/conversations/${convId}/state`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearHistory: true }),
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Could not delete conversation');
      ++inboxLoadGeneration.current;
      setConversations(prev => prev.filter(c => c.id !== convId));
      if (activeConvIdRef.current === convId) closeThread();
      inboxChanged();
      void loadConversations();
    } catch {
      window.alert('Could not delete this conversation for you. Please try again.');
    }
  }

  async function submitEdit() {
    if (!editingMsg || !draft.trim() || !otherUserPublicKey || sending || !keyReady) return;
    const generation = threadOpenGeneration.current;
    setSending(true);
    try {
      const encrypted = await encryptMessage(draft.trim(), otherUserPublicKey, myId);
      if (generation !== threadOpenGeneration.current) return;
      if (await changeMessage(editingMsg.id, encrypted)) {
        setMessages(prev => prev.map(m => m.id === editingMsg.id
          ? { ...m, ...encrypted, plaintext: draft.trim(), editedAt: new Date().toISOString() } : m));
        setEditingMsg(null);
        if (draftText.current === draft) setDraft('');
      }
    } catch { if (generation === threadOpenGeneration.current) setSendError('Could not save this edit.'); }
    finally { if (generation === threadOpenGeneration.current) setSending(false); }
  }

  async function toggleReaction(msgId: number, emoji: string) {
    setReactionPickerMsgId(null);
    const res = await fetch(`/api/messages/${msgId}/reactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ emoji }),
    }).catch(() => null);
    if (!res?.ok) { setActionError('Could not update this reaction.'); return; }
    if (activeConvId && activeConvId === activeConvIdRef.current && !connected) {
      void loadFolder(folder, activeConvId, otherUserPublicKey, messageTargetRef.current);
    }
  }

  // ── Auth guard ────────────────────────────────────────────────────────────

  if (!isPending && !session) {
    return (
      <main className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center space-y-4">
          <MessageCircle className="w-12 h-12 mx-auto" style={{ color: 'hsl(var(--muted-foreground))' }} />
          <p style={{ color: 'hsl(var(--muted-foreground))' }}>{pageContent.signInPrompt}</p>
          <Button onClick={() => navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`)} className="bg-primary text-primary-foreground">
            {pageContent.signInButton}
          </Button>
        </div>
      </main>
    );
  }

  const totalUnread = conversations.filter(c => !c.isArchived).reduce((n, c) => n + c.unreadCount, 0)
    + groups.filter(g => !g.isArchived).reduce((n, g) => n + g.unreadCount, 0);

  // ── Render ────────────────────────────────────────────────────────────────

  const filteredConversations = conversations.filter(conv => {
    if (conv.isHidden) return false;
    const matchesSearch = !inboxSearch || (
      (conv.otherUser?.name ?? '').toLowerCase().includes(inboxSearch.toLowerCase()) ||
      (conv.otherUser?.username ?? '').toLowerCase().includes(inboxSearch.toLowerCase())
    );
    // Always show the currently-open conversation regardless of filter —
    // marking messages as read drops unreadCount to 0, which would otherwise hide
    // the active thread and make it appear messages vanished.
    let matchesFilter: boolean;
    if (inboxFilter === 'all') {
      // 'all' hides archived conversations unless they're the active one
      matchesFilter = !conv.isArchived;
    } else if (inboxFilter === 'unread') {
      matchesFilter = (conv.unreadCount > 0 && !conv.isArchived) || conv.id === activeConvId;
    } else if (inboxFilter === 'archived') {
      matchesFilter = Boolean(conv.isArchived);
    } else if (inboxFilter === 'groups') {
      // Groups tab: show nothing from DM list (groups come from separate state)
      matchesFilter = false;
    } else if (inboxFilter === 'requests') {
      // Requests tab: show nothing from DM list (requests come from separate state)
      matchesFilter = false;
    } else {
      // 'read'
      matchesFilter = (conv.unreadCount === 0 && !conv.isArchived) || conv.id === activeConvId;
    }
    return matchesSearch && matchesFilter;
  });

  const matchingGroups = groups.filter(group => {
    if (!group.name.toLowerCase().includes(inboxSearch.trim().toLowerCase())) return false;
    if (inboxFilter === 'archived') return group.isArchived;
    if (group.isArchived) return false;
    return inboxFilter === 'groups' || inboxFilter === 'all' || (inboxFilter === 'unread' && group.unreadCount > 0);
  });
  const inboxRows = [
    ...filteredConversations.map(conv => ({ conv, group: null, time: conv.lastMessage?.createdAt ?? conv.updatedAt })),
    ...matchingGroups.map(group => ({ conv: null, group, time: group.lastMessage?.createdAt ?? group.updatedAt })),
  ].sort((a, b) =>
    Number(!!(b.conv ?? b.group).isPinned) - Number(!!(a.conv ?? a.group).isPinned)
      || (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));

  const renderGroupRow = (group: GroupSummary, idx: number) => (
<motion.button
                    key={`group-${group.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx, 6) * 0.04 }}
                    data-group-id={group.id}
                    onClick={() => void openGroupThread(group.id)}
                    className="w-full flex items-center gap-3.5 px-4 py-2.5 text-left active:opacity-60 transition-opacity"
                    style={{ borderBottom: '1px solid hsl(var(--border) / 0.5)', background: activeGroupId === group.id ? 'hsl(var(--muted) / 0.5)' : 'transparent' }}>
                    <span className="relative flex-shrink-0">
                      <div className="rounded-full flex items-center justify-center"
                        style={{ width: 42, height: 42, background: 'linear-gradient(135deg, hsl(var(--accent)) 0%, hsl(var(--primary)) 100%)', border: '2px solid hsl(var(--border))' }}>
                        {group.avatarUrl ? (
                          <img src={uploadedMediaUrl(group.avatarUrl)} alt={group.name} className="w-full h-full rounded-full object-cover" />
                        ) : (
                          <Users className="w-5 h-5" style={{ color: 'hsl(var(--primary-foreground))' }} />
                        )}
                      </div>
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={'text-sm font-semibold truncate ' + (group.unreadCount > 0 ? 'font-bold' : '')}
                          style={{ color: 'hsl(var(--foreground))' }}>
                          {group.name}
                        </span>
                        <span className="text-xs flex-shrink-0" style={{ color: 'hsl(var(--muted-foreground))' }}>
                          {formatTime(group.lastMessage?.createdAt ?? group.updatedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-0.5 gap-2">
                        <span className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>
                          {group.lastMessage?.content ?? 'No messages yet'}
                        </span>
                        {group.unreadCount > 0 && (
                          <span className="text-xs min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center font-semibold flex-shrink-0"
                            style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                            {group.unreadCount > 9 ? '9+' : group.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.button>
  );

  const messageLinkNotice = (fromActivity || messageLinkError || viewingMessageId) ? (
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 text-sm" aria-live="polite">
          {fromActivity && <button className="inline-flex min-h-11 items-center gap-2 text-primary" onClick={returnToActivity}><ArrowLeft className="h-4 w-4" />Back to Activity</button>}
          {messageLinkError && <p role="status" className="text-muted-foreground">{messageLinkError}</p>}
          {!messageLinkError && viewingMessageId && activeConvId && activeOtherUser && (
            <button className="min-h-11 text-primary underline underline-offset-4" onClick={() => {
              setSearchParams(params => { const next = new URLSearchParams(params); next.delete('message'); return next; }, { replace: true, state: location.state });
            }}>Latest messages</button>
          )}
          {messageLinkError && <Link to="/community/notifications" className="min-h-11 inline-flex items-center text-primary">Return to Activity</Link>}
        </div>
      ) : null;


  const threadPanel = (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {activeGroupId ? (
              <GroupThreadView key={activeGroupId}
                group={groups.find(g => g.id === activeGroupId) ?? null}
                messages={groupMessages}
                members={groupMembers}
                loading={loadingGroupMsgs}
                myId={myId}
                draft={groupDraft}
                setDraft={setGroupDraft}
                sending={sendingGroup}
                sendError={groupSendError}
                onSend={() => void sendGroupMessage()}
                onLeave={() => void leaveGroup(activeGroupId)}
                mobile={mobile}
                hasMore={groupHasMore}
                loadingOlder={groupLoadingOlder}
                onLoadOlder={() => void loadGroupThread(activeGroupId, 'older')}
                onAtBottom={setAtBottom}
                onClose={closeThread}
              />
            ) : !activeConvId ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
                <div className="w-16 h-16 rounded-full flex items-center justify-center"
                  style={{ background: 'hsl(var(--muted))' }}>
                  <Lock className="w-7 h-7" style={{ color: 'hsl(var(--muted-foreground))' }} />
                </div>
                <p className="font-serif text-lg" style={{ color: 'hsl(var(--foreground))' }}>{pageContent.emptyThread}</p>
                <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>{pageContent.emptyThreadHint}</p>
              </div>
            ) : (
              <DirectThread
                key={activeConvId}
                listRef={mobileMessageList}
                onScroll={onScroll}
                loadError={threadLoadError}
                onRetry={() => void loadFolder(folder, activeConvId, otherUserPublicKey, messageTargetRef.current)}
                onBack={() => {
                  pendingDraft.current?.();
                  if (fromActivity) returnToActivity();
                  else closeThread();
                }}
                refreshOtherUserKey={refreshOtherUserKey}
                deleteConversation={deleteConversation}
                activeOtherUser={activeOtherUser}
                messages={messages}
                loadingMsgs={loadingMsgs}
                folder={folder}
                switchFolder={switchFolder}
                myId={myId}
                draft={draft}
                setDraft={value => {
                  if (!editingMsg) draftChanged.current = true;
                  setDraft(value);
                }}
                sending={sending}
                handleSend={handleSend}
                otherUserPublicKey={keyReady ? otherUserPublicKey : null}
                openMenuId={openMenuId}
                setOpenMenuId={setOpenMenuId}
                updateMessageStatus={updateMessageStatus}
                bottomRef={bottomRef}
                inputRef={inputRef}
                otherIsTyping={otherIsTyping}
                lastReadMsgId={lastReadMsgId}
                replyTo={replyTo}
                setReplyTo={setReplyTo}
                editingMsg={editingMsg}
                setEditingMsg={value => {
                  pendingDraft.current?.();
                  draftChanged.current = false;
                  setEditingMsg(value);
                }}
                reactionPickerMsgId={reactionPickerMsgId}
                setReactionPickerMsgId={setReactionPickerMsgId}
                toggleReaction={toggleReaction}
                softDeleteMessage={softDeleteMessage}
                wallpaper={wallpaper}
                isCoven={isCoven}
                covenStatus={covenStatus}
                covenConnectionId={covenConnectionId}
                onCovenAction={handleCovenAction}
                onOpenWallpaperPicker={() => { /* inline only */ }}
                onSaveWallpaper={(prefs) => { setWallpaper(prefs); void fetch(`/api/conversations/${activeConvId}/wallpaper`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(prefs) }); }}
                activeConvId={activeConvId}
                showSearch={showSearch}
                onToggleSearch={() => setShowSearch(v => !v)}
                onSearchJump={scrollToMessage}
                sendError={sendError}
                hasMoreMessages={hasMoreMessages}
                loadingOlder={loadingOlder}
                onLoadOlder={() => void loadOlderMessages()}
                deleteForSelf={deleteForSelf}
                showSharedMedia={showSharedMedia}
                onToggleSharedMedia={() => setShowSharedMedia(v => !v)}
                onReportMessage={openReport}
                onBlockUser={blockUserFromConversation}
              />
            )}
          </div>
  );

  return (
    <>
      <Helmet>
        <title>{pageContent.title} — Spellful</title>
        <meta name="description" content="Private encrypted messages between Spellful members." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className={mobileView === 'thread' ? 'hidden md:block' : ''}>{messageLinkNotice}</div>

      {/* Horoscope popup removed — now shown as inline strip in sidebar */}

      {/* Messaging privacy settings modal */}
      <MessagingPrivacyModal open={showPrivacySettings} onSaved={() => { void loadConversations(); inboxChanged(); }} onClose={() => setShowPrivacySettings(false)} />
      {actionError && typeof document !== 'undefined' && createPortal(
        <div role="alert" className="fixed inset-x-3 top-16 z-[90] mx-auto flex max-w-md justify-between gap-3 rounded-xl border bg-card p-4 text-sm shadow-xl">
          {actionError}<button className="text-primary" onClick={() => setActionError('')}>Dismiss</button>
        </div>, document.body)}


      <div className="mx-auto max-w-6xl md:px-4 md:py-6">
        <div className="md:flex md:h-[calc(100dvh-11rem)] md:min-h-[560px] md:overflow-hidden md:rounded-2xl md:border md:bg-card">
          {/* Both layouts use the same search, filters, requests and group inbox. */}
          <div className={`flex-col md:w-80 md:shrink-0 md:overflow-y-auto md:border-r md:[&>*]:shrink-0 lg:w-96 ${mobileView === 'thread' ? 'hidden md:flex' : 'flex'}`}>
          <div className="flex items-center justify-between px-4 pt-2 pb-1">
            <div className="w-[65px] h-9 overflow-hidden">
              <img
                src="/airo-assets/images/logo/horizontal"
                alt="Spellful"
                className="max-w-none w-[72px] h-auto -ml-1"
                style={{ filter: 'drop-shadow(0 0 7px hsl(var(--primary) / 0.25))' }}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowPrivacySettings(true)}
                className="w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90"
                style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))', border: '1px solid hsl(var(--border))' }}
                aria-label="Messaging privacy settings">
                <Settings className="w-4 h-4" />
              </button>
              <button
                onClick={() => { if (showCompose) clearShare(); setShowCompose(v => !v); setComposeQuery(''); setComposeResults([]); }}
                className="w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-90"
                style={{
                  background: showCompose ? 'hsl(var(--muted))' : 'hsl(var(--primary))',
                  color: showCompose ? 'hsl(var(--muted-foreground))' : 'hsl(var(--primary-foreground))',
                  border: showCompose ? '1px solid hsl(var(--border))' : 'none',
                }}
                aria-label={showCompose ? 'Cancel' : 'New message'}>
                {showCompose ? <XIcon className="w-4 h-4" /> : <PenSquare className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-4 pb-2">
            <h1 className="font-serif text-2xl font-bold text-foreground">Messages</h1>
            <button
              onClick={() => {
                setInboxFilter(inboxFilter === 'requests' ? 'all' : 'requests');
                setOpenedRequest(null);
                void loadMessageRequests();
              }}
              aria-pressed={inboxFilter === 'requests'}
              className="rounded-full border border-border px-3 py-2 text-xs font-semibold text-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
              Requests{msgRequests.length > 0 ? ` (${msgRequests.length})` : ''}
            </button>
          </div>
          {myId && (keyReady || keyError != null) && (
            <KeyRecovery userId={myId} error={keyError} onReady={() => setKeyRefresh(n => n + 1)} />
          )}
          {/* Search bar */}
          <div className="px-4 pb-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: 'hsl(var(--muted-foreground))' }} />
              <input
                id="mobile-inbox-search"
                type="search"
                value={inboxSearch}
                onChange={e => setInboxSearch(e.target.value)}
                placeholder="Search conversations…"
                className="w-full pl-9 pr-4 py-2.5 text-sm rounded-2xl outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                style={{
                  background: 'hsl(var(--muted))',
                  color: 'hsl(var(--foreground))',
                  border: '1px solid hsl(var(--border))',
                }}
              />
              {inboxSearch && (
                <button
                  onClick={() => setInboxSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center"
                  aria-label="Clear search">
                  <XIcon className="w-3.5 h-3.5" style={{ color: 'hsl(var(--muted-foreground))' }} />
                </button>
              )}
            </div>
          </div>

          {/* Filter tabs */}
          <div className="flex items-center gap-1 px-4 pb-2 overflow-x-auto scrollbar-none">
            {([
              { id: 'all' as const, label: 'All' },
              { id: 'unread' as const, label: totalUnread > 0 ? `Unread (${totalUnread})` : 'Unread' },
              { id: 'groups' as const, label: groupInvitations.length ? `Groups (${groupInvitations.length})` : 'Groups' },
              { id: 'archived' as const, label: 'Archived' },
            ] as { id: 'all' | 'unread' | 'read' | 'requests' | 'groups' | 'archived'; label: string }[]).map(f => (
              <button
                key={f.id}
                onClick={() => { setInboxFilter(f.id); setOpenedRequest(null); }}
                aria-pressed={inboxFilter === f.id}
                className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all"
                style={{
                  background: inboxFilter === f.id ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                  color: inboxFilter === f.id ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))',
                  border: inboxFilter === f.id ? 'none' : '1px solid hsl(var(--border))',
                }}>
                {f.label}
              </button>
            ))}
          </div>

          {inboxFilter === 'all' && <ActiveNowStrip users={friends} presence={batchPresence} />}

          {/* ── Mobile requests panel ── */}
          {inboxFilter === 'requests' && (
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 md:flex-none md:overflow-visible">
              <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                These members want to message you. Accept to move them to your inbox, or decline to remove the request.
              </p>
              {requestError ? (
                <button className="text-xs underline text-primary" onClick={() => void loadMessageRequests()}>Could not load requests. Retry</button>
              ) : !msgRequestsLoaded ? (
                <p role="status" className="text-xs text-muted-foreground">Loading requests…</p>
              ) : msgRequests.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-12 text-center">
                  <MessageCircle className="w-10 h-10 opacity-20" style={{ color: 'hsl(var(--muted-foreground))' }} />
                  <p className="text-sm font-medium" style={{ color: 'hsl(var(--foreground))' }}>No pending requests</p>
                  <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>New message requests will appear here</p>
                </div>
              ) : (
                msgRequests.map(req => (
                  <div key={req.id} className="space-y-2 rounded-xl border border-border bg-muted p-3">
                    <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpenedRequest(openedRequest === req.id ? null : req.id)} aria-expanded={openedRequest === req.id}>
                      <Avatar user={{ id: req.requesterId, name: req.requesterName, username: req.requesterUsername, image: req.requesterImage }} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{req.requesterName ?? req.requesterUsername ?? 'Member'}</span>
                        <span className="block truncate text-xs text-muted-foreground">{requestPreviews[req.id] ?? 'Encrypted message'}</span>
                      </span>
                      {(req.latest?.createdAt ?? req.createdAt) && <span className="text-xs text-muted-foreground">{formatTime((req.latest?.createdAt ?? req.createdAt)!)}</span>}
                    </button>
                    {openedRequest === req.id && (
                      <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg bg-background p-3 text-sm">
                        {!requestMessages ? (messageLinkError ?? (requestError ? 'Could not load this request.' : 'Loading message…')) : requestMessages.map(message => (
                          <div key={message.id} data-message-id={message.id} tabIndex={-1} className="break-words">
                            {message.plaintext ?? 'Encrypted message'}
                            {message.senderId !== myId && !message.deletedAt &&
                              <button className="block min-h-9 text-xs text-destructive underline" onClick={() => openReport(message.id)}>Report message</button>}
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="default" disabled={!!requestActionId}
                        onClick={() => void handleMsgRequest(req.id, 'accept')}
                        className="text-xs h-8 px-3 rounded-full">
                        Accept
                      </Button>
                      <Button size="sm" variant="outline" disabled={!!requestActionId}
                        onClick={() => void handleMsgRequest(req.id, 'decline')}
                        className="text-xs h-8 px-3 rounded-full">
                        Decline
                      </Button>
                      <Button size="sm" variant="ghost" disabled={!!requestActionId} onClick={() => void blockUserFromConversation(req.requesterId)}>Block</Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ── Inline compose panel (mobile) ── */}
          <AnimatePresence>
            {showCompose && (
              <motion.div
                key="inline-compose-mobile"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden mx-4 mb-2 rounded-2xl"
                style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}>
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold" style={{ color: 'hsl(var(--foreground))' }}>New Message</p>
                    <button
                      onClick={() => { clearShare(); setShowCompose(false); }}
                      className="w-7 h-7 rounded-full flex items-center justify-center"
                      style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}
                      aria-label="Close">
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                      style={{ color: 'hsl(var(--muted-foreground))' }} />
                    <input
                      autoFocus
                      aria-label="Search members to message"
                      type="text"
                      placeholder="Search by name or @username…"
                      value={composeQuery}
                      onChange={e => setComposeQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2.5 rounded-xl text-sm focus-visible:ring-2 focus-visible:ring-primary"
                      style={{
                        background: 'hsl(var(--muted))',
                        border: '1px solid hsl(var(--border))',
                        color: 'hsl(var(--foreground))',
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1 max-h-56 overflow-y-auto">
                    {composeError && <p role="alert" className="px-2 py-1 text-sm">{composeError}</p>}
                    {composeSearching && (
                      <p className="text-sm text-center py-3" style={{ color: 'hsl(var(--muted-foreground))' }}>Searching…</p>
                    )}
                    {!composeError && !composeSearching && composeQuery.trim().replace(/^@/, '').length >= 2 && composeResults.length === 0 && (
                      <p role="status" className="text-sm text-center py-3 text-muted-foreground">
                        No matches. Try a shorter name or <Link className="underline" to="/community/discover">discover members</Link>.
                      </p>
                    )}
                    {!composeSearching && composeQuery.trim().replace(/^@/, '').length < 2 && (
                      <p className="text-sm text-center py-3" style={{ color: 'hsl(var(--muted-foreground))' }}>Type 2+ characters to search</p>
                    )}
                    {composeResults.map(u => (
                      <button
                        key={u.id}
                        onClick={() => void startConversationWith(u)}
                        disabled={!!composeStarting}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors"
                        style={{ opacity: composeStarting === u.id ? 0.6 : 1 }}>
                        <Avatar user={u} size={36} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate" style={{ color: 'hsl(var(--foreground))' }}>
                            {u.name ?? u.username ?? 'Unknown'}
                          </p>
                          {u.username && (
                            <p className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>@{u.username}</p>
                          )}
                        </div>
                        {composeStarting === u.id ? (
                          <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Opening…</span>
                        ) : (
                          <Send className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'hsl(var(--primary))' }} />
                        )}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => { setShowCompose(false); navigate('/community/discover'); }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-opacity hover:opacity-80"
                    style={{ color: 'hsl(var(--muted-foreground))' }}>
                    <Users className="w-4 h-4" />
                    Browse member directory
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Conversation rows */}
          <div className="flex-1 overflow-y-auto md:flex-none md:overflow-visible">
            {inboxFilter === 'groups' || inboxFilter === 'requests' ? null : loadingConvs || (loadingGroups && inboxRows.length === 0) ? (
              <div className="flex flex-col gap-0 px-0 pt-2">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="flex items-center gap-3.5 px-5 py-3.5 animate-pulse"
                    style={{ borderBottom: '1px solid hsl(var(--border) / 0.4)' }}>
                    <div className="w-13 h-13 rounded-full flex-shrink-0" style={{ width: 52, height: 52, background: 'hsl(var(--muted))' }} />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 rounded-full w-1/3" style={{ background: 'hsl(var(--muted))' }} />
                      <div className="h-2.5 rounded-full w-2/3" style={{ background: 'hsl(var(--muted))' }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : convLoadError ? (
              <div className="flex flex-col items-center justify-center gap-4 px-8 pt-16 text-center">
                <div className="w-20 h-20 rounded-full flex items-center justify-center"
                  style={{ background: 'hsl(var(--muted))' }}>
                  <MessageCircle className="w-9 h-9" style={{ color: 'hsl(var(--destructive))' }} />
                </div>
                <p className="font-serif text-lg" style={{ color: 'hsl(var(--foreground))' }}>Couldn't load messages</p>
                <p className="text-sm leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  There was a problem retrieving your conversations. Your messages are safe — please try again.
                </p>
                <button
                  onClick={() => { setConvLoadError(false); setLoadingConvs(true); void loadConversations(true); }}
                  className="mt-2 px-6 py-2.5 rounded-full text-sm font-medium transition-opacity active:opacity-70"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                  Try again
                </button>
              </div>
            ) : isOffline ? (
              <div className="flex flex-col items-center justify-center gap-4 px-8 pt-16 text-center">
                <div className="w-16 h-16 rounded-full flex items-center justify-center"
                  style={{ background: 'hsl(var(--muted))' }}>
                  <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"
                    style={{ color: 'hsl(var(--muted-foreground))' }}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M8.111 8.111A5.5 5.5 0 0112 7c1.657 0 3.156.733 4.172 1.899M15.536 15.536A5.5 5.5 0 0112 17a5.5 5.5 0 01-3.536-1.464M1.5 1.5l21 21" />
                  </svg>
                </div>
                <p className="font-serif text-lg" style={{ color: 'hsl(var(--foreground))' }}>You're offline</p>
                <p className="text-sm leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  Your messages are safe. Check your connection and we'll reconnect automatically.
                </p>
                <button
                  onClick={() => { setConvLoadError(false); setLoadingConvs(true); void loadConversations(true); }}
                  className="mt-1 px-6 py-2.5 rounded-full text-sm font-medium transition-opacity active:opacity-70"
                  style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--foreground))', border: '1px solid hsl(var(--border))' }}>
                  Check connection
                </button>
              </div>
            ) : inboxRows.length === 0 && inboxFilter === 'all' && !inboxSearch ? null : inboxRows.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 px-8 text-center gap-3">
                {inboxSearch ? (
                  <>
                    <svg viewBox="0 0 24 24" className="w-10 h-10 opacity-25" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"
                      style={{ color: 'hsl(var(--muted-foreground))' }}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 15.803 7.5 7.5 0 0015.803 15.803z" />
                    </svg>
                    <p className="text-sm font-medium" style={{ color: 'hsl(var(--foreground))' }}>No results for "{inboxSearch}"</p>
                    <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Try a different name or username</p>
                    <button onClick={() => setInboxSearch('')} className="text-xs underline mt-1" style={{ color: 'hsl(var(--primary))' }}>
                      Clear search
                    </button>
                  </>
                ) : inboxFilter === 'unread' ? (
                  <>
                    <svg viewBox="0 0 24 24" className="w-10 h-10 opacity-25" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"
                      style={{ color: 'hsl(var(--primary))' }}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-sm font-medium" style={{ color: 'hsl(var(--foreground))' }}>All caught up ✨</p>
                    <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>No unread messages right now</p>
                    <button onClick={() => setInboxFilter('all')} className="text-xs underline mt-1" style={{ color: 'hsl(var(--primary))' }}>
                      View all conversations
                    </button>
                  </>
                ) : inboxFilter === 'archived' ? (
                  <>
                    <svg viewBox="0 0 24 24" className="w-10 h-10 opacity-25" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"
                      style={{ color: 'hsl(var(--muted-foreground))' }}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                    </svg>
                    <p className="text-sm font-medium" style={{ color: 'hsl(var(--foreground))' }}>No archived conversations</p>
                    <p className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Archived chats will appear here</p>
                    <button onClick={() => setInboxFilter('all')} className="text-xs underline mt-1" style={{ color: 'hsl(var(--primary))' }}>
                      Back to inbox
                    </button>
                  </>
                ) : (
                  <>
                    <MessageCircle className="w-10 h-10 opacity-25" style={{ color: 'hsl(var(--muted-foreground))' }} />
                    <p className="text-sm font-medium" style={{ color: 'hsl(var(--foreground))' }}>No conversations here</p>
                    <button onClick={() => setInboxFilter('all')} className="text-xs underline mt-1" style={{ color: 'hsl(var(--primary))' }}>
                      Back to inbox
                    </button>
                  </>
                )}
              </div>
            ) : (
              inboxRows.map(({ conv, group }, idx) => group ? renderGroupRow(group, idx) : conv && (
                <React.Fragment key={conv.id}>
                  <div className="relative group" style={{ borderBottom: '1px solid hsl(var(--border) / 0.5)' }}>
                    <motion.button
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx, 6) * 0.04 }}
                    data-conversation-id={conv.id}
                    onClick={() => conv.otherUser && void openConversation(conv.id, conv.otherUser)}
                    onContextMenu={(e) => { e.preventDefault(); setConvMenuId(convMenuId === conv.id ? null : conv.id); }}
                    className="w-full flex items-center gap-3.5 py-2.5 pl-4 pr-14 text-left active:opacity-60 transition-opacity">
                    <span className="relative flex-shrink-0">
                      <Avatar user={conv.otherUser} size={42} />
                      {conv.otherUser && (
                        <div className="absolute bottom-0 right-0">
                          <OnlineDot userId={conv.otherUser.id} size={12} presenceData={batchPresence[conv.otherUser.id] ?? null} />
                        </div>
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className={'text-sm truncate ' + (conv.unreadCount > 0 ? 'font-semibold' : 'font-medium')}
                          style={{ color: 'hsl(var(--foreground))' }}>
                          {conv.otherUser?.name ?? conv.otherUser?.username ?? 'Unknown'}
                          {conv.isCoven && <span className="ml-1 text-xs" title="Coven friend">🔮</span>}
                          {conv.isPinned && <span className="ml-1 text-xs" title="Pinned">📌</span>}
                          {conv.isMuted && <span className="ml-1 text-xs opacity-60">🔇</span>}
                        </span>
                        {conv.lastMessage && (
                          <span className={'text-xs flex-shrink-0 ' + (conv.unreadCount > 0 ? 'font-semibold' : '')}
                            style={{ color: conv.unreadCount > 0 ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))' }}>
                            {formatTime(conv.lastMessage.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between mt-0.5 gap-2">
                        <span className={'text-xs truncate ' + (conv.unreadCount > 0 ? 'font-medium' : '')}
                          style={{ color: conv.unreadCount > 0 ? 'hsl(var(--foreground) / 0.85)' : 'hsl(var(--muted-foreground))' }}>
                          {conv.lastMessage
                            ? conv.lastMessage.systemMessage
                              ? richCardPreview(conv.lastMessage.systemMessage)
                              : conv.lastMessage.senderId === session?.user?.id
                                ? `You: ${inboxPreviews[conv.id] ?? 'Encrypted message'}`
                                : inboxPreviews[conv.id] ?? 'Encrypted message'
                            : 'No messages yet'}
                        </span>
                        <span className="flex items-center gap-1 flex-shrink-0">
                          {conv.isStarred && <span className="text-xs">⭐</span>}
                          {conv.unreadCount > 0 ? (
                            <span className="text-xs min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center font-semibold"
                              style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                              {conv.unreadCount > 9 ? '9+' : conv.unreadCount}
                            </span>
                          ) : conv.lastMessage?.senderId === session?.user?.id ? (
                            <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>Sent</span>
                          ) : null}
                        </span>
                      </div>
                    </div>
                    </motion.button>
                    <button
                      onClick={() => setConvMenuId(convMenuId === conv.id ? null : conv.id)}
                      className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground"
                      aria-haspopup="dialog" aria-label="Conversation options"
                      aria-expanded={convMenuId === conv.id}>
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  {/* Conversation context menu */}
                  {convMenuId === conv.id && (
                    <>
                      <Dialog open onOpenChange={open => { if (!open) setConvMenuId(null); }}>
                      <DialogContent className="z-[81] max-h-[85dvh] w-[92vw] max-w-xs gap-1 overflow-y-auto rounded-2xl p-4 [&_button]:min-h-10" overlayClassName="z-[80]">
                        <DialogTitle className="pr-7 font-serif">Conversation options</DialogTitle>
                        <DialogDescription>{conv.otherUser?.name ?? conv.otherUser?.username ?? 'Member'}</DialogDescription>
                        <button onClick={() => void convStateAction(conv.id, { isPinned: !conv.isPinned })}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs hover:opacity-80 text-left"
                          style={{ color: 'hsl(var(--foreground))' }}>
                          📌 {conv.isPinned ? 'Unpin' : 'Pin conversation'}
                        </button>
                        <button onClick={() => void convStateAction(conv.id, { isStarred: !conv.isStarred })}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs hover:opacity-80 text-left"
                          style={{ color: 'hsl(var(--foreground))' }}>
                          ⭐ {conv.isStarred ? 'Unstar' : 'Star conversation'}
                        </button>
                        <button onClick={() => void convStateAction(conv.id, { isArchived: !conv.isArchived })}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs hover:opacity-80 text-left"
                          style={{ color: 'hsl(var(--foreground))' }}>
                          📁 {conv.isArchived ? 'Unarchive' : 'Archive'}
                        </button>
                        <button onClick={() => void convStateAction(conv.id, { isMuted: !conv.isMuted })}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs hover:opacity-80 text-left"
                          style={{ color: 'hsl(var(--foreground))' }}>
                          🔇 {conv.isMuted ? 'Unmute' : 'Mute notifications'}
                        </button>
                        <div style={{ borderTop: '1px solid hsl(var(--border))' }} className="my-1" />
                        {conv.otherUser && (
                          <button onClick={() => { setConvMenuId(null); void blockUserFromConversation(conv.otherUser!.id); }}
                            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs hover:opacity-80 text-left"
                            style={{ color: 'hsl(var(--destructive))' }}>
                            🚫 Block member
                          </button>
                        )}
                        <button onClick={() => {
                          setConvMenuId(null);
                          if (window.confirm('Delete this conversation for you? The other person keeps their history.')) {
                            void deleteConversation(conv.id);
                          }
                        }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs hover:opacity-80 text-left"
                          style={{ color: 'hsl(var(--destructive))' }}>
                          🗑 Delete for me
                        </button>
                      </DialogContent>
                      </Dialog>
                    </>
                  )}
                  </div>
                </React.Fragment>
              ))
            )}
            {hasMoreChats && !['groups', 'requests'].includes(inboxFilter) &&
              <button className="min-h-11 w-full text-sm text-primary" onClick={() => void loadConversations(false, true)}>Load more conversations</button>}
            {inboxFilter === 'all' && !loadingConvs && !loadingGroups && !convLoadError && !isOffline && inboxRows.length === 0 && !inboxSearch && !hasMoreChats && (
              <footer className="mx-4 my-4 rounded-2xl border border-border bg-card px-4 py-4">
                <p className="mb-3 font-serif text-base text-foreground">Every connection begins with a little magic</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setShowCompose(true);
                      setComposeQuery('');
                      setComposeResults([]);
                      document.getElementById('mobile-inbox-search')?.scrollIntoView({ block: 'start' });
                    }}
                    className="min-h-10 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground">
                    Start a Conversation
                  </button>
                  <Link to="/community/discover" className="inline-flex min-h-10 items-center rounded-full border border-border px-3 text-xs font-semibold text-foreground">
                    Discover Members
                  </Link>
                </div>
              </footer>
            )}

            {/* ── Groups action bar ── */}
            {inboxFilter === 'groups' && (
              <div className="flex items-center justify-between px-5 py-2.5" style={{ borderBottom: '1px solid hsl(var(--border) / 0.5)' }}>
                <button
                  onClick={() => { setGroupActionError(''); setShowGroupInvitations(true); void loadGroupInvitations(); }}
                  className="flex items-center gap-1.5 text-xs font-medium transition-opacity active:opacity-70"
                  style={{ color: 'hsl(var(--muted-foreground))' }}>
                  <UserCheck className="w-3.5 h-3.5" />
                  Invitations
                  {groupInvitations.length > 0 && (
                    <span className="ml-0.5 w-4 h-4 rounded-full text-xs flex items-center justify-center font-semibold"
                      style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                      {groupInvitations.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => { setGroupActionError(''); setShowCreateGroup(true); }}
                  className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-opacity active:opacity-70"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                  <Users className="w-3 h-3" />
                  New Group
                </button>
              </div>
            )}
            {/* ── Groups list (shown when Groups tab is active) ── */}
            {inboxFilter === 'groups' && (
              loadingGroups ? (
                <div className="flex flex-col gap-0">
                  {[0,1,2].map(i => (
                    <div key={i} className="flex items-center gap-3.5 px-5 py-3.5 animate-pulse"
                      style={{ borderBottom: '1px solid hsl(var(--border) / 0.4)' }}>
                      <div className="w-13 h-13 rounded-full flex-shrink-0" style={{ width: 52, height: 52, background: 'hsl(var(--muted))' }} />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 rounded-full w-1/3" style={{ background: 'hsl(var(--muted))' }} />
                        <div className="h-2.5 rounded-full w-2/3" style={{ background: 'hsl(var(--muted))' }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : groupsLoadError && groups.length === 0 ? (
                <div className="flex flex-col items-center gap-2 p-6" role="status">
                  <p>Group chats could not be loaded.</p>
                  <button onClick={() => void loadGroups()} className="text-primary">Retry</button>
                </div>
              ) : matchingGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-4 px-8 pt-12 pb-8 text-center">
                  <div className="w-16 h-16 rounded-full flex items-center justify-center"
                    style={{ background: 'hsl(var(--muted))' }}>
                    <Users className="w-7 h-7" style={{ color: 'hsl(var(--primary))' }} />
                  </div>
                  <p className="font-serif text-lg" style={{ color: 'hsl(var(--foreground))' }}>No group chats yet</p>
                  <p className="text-sm leading-relaxed" style={{ color: 'hsl(var(--muted-foreground))' }}>
                    Create a group to chat with multiple members at once.
                  </p>
                  <button
                    onClick={() => { setGroupActionError(''); setShowCreateGroup(true); }}
                    className="mt-1 px-6 py-2.5 rounded-full text-sm font-medium transition-opacity active:opacity-70"
                    style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                    Create a Group
                  </button>
                </div>
              ) : (
                matchingGroups.map(renderGroupRow)
              )
            )}
          </div>

          {/* Install banner — shared component */}
          <div className="mx-4 mb-2">
            <InstallBanner />
          </div>

          {push.status && (push.status !== 'granted' || testNotifStatus === 'unregistered') && (
            <div className="px-4 pb-2">
              <button
                onClick={() => { setTestNotifStatus('idle'); void push.enable(); }}
                disabled={push.status === 'saving'}
                className="w-full min-h-11 rounded-2xl border border-border px-3 text-sm font-medium text-primary disabled:opacity-50">
                {push.status === 'saving' ? 'Enabling notifications…'
                  : push.status === 'retry' || testNotifStatus === 'unregistered'
                    ? 'Retry push registration' : 'Enable push notifications'}
              </button>
            </div>
          )}
          {push.status === 'granted' && testNotifStatus !== 'unregistered' && (
            <div className="px-4 pb-2">
              <button
                onClick={() => void sendTestNotification()}
                disabled={testNotifStatus === 'sending'}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl text-xs font-medium transition-opacity active:opacity-70 disabled:opacity-50"
                style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))', border: '1px solid hsl(var(--border))' }}>
                {testNotifStatus === 'sending' && '⏳ Sending…'}
                {testNotifStatus === 'sent' && 'Test alert accepted. Check your notifications.'}
                {testNotifStatus === 'unavailable' && 'Browser push is currently unavailable.'}
                {testNotifStatus === 'error' && 'Could not send a test alert. Try again later.'}
                {testNotifStatus === 'idle' && '🔔 Test push notification'}
              </button>
            </div>
          )}

          {/* Bottom bar — quick actions */}
          <div className="flex flex-wrap items-center justify-between gap-1 px-4 py-3"
            style={{ borderTop: '1px solid hsl(var(--border))', background: 'hsl(var(--card))' }}>
            <button
              onClick={() => navigate('/community/discover')}
              className="flex min-h-10 items-center gap-1.5 text-xs transition-opacity active:opacity-70"
              style={{ color: 'hsl(var(--muted-foreground))' }}>
              <Users className="w-3.5 h-3.5" />
              Discover members
            </button>
            <button
              onClick={() => setShowPrivacySettings(true)}
              className="flex min-h-10 items-center gap-1.5 text-xs transition-opacity active:opacity-70"
              style={{ color: 'hsl(var(--muted-foreground))' }}>
              <ShieldCheck className="w-3.5 h-3.5" />
              Privacy
            </button>
            <button
              onClick={() => setShowBlockedMembers(true)}
              className="flex min-h-10 items-center gap-1.5 text-xs transition-opacity active:opacity-70"
              style={{ color: 'hsl(var(--muted-foreground))' }}>
              <ShieldOff className="w-3.5 h-3.5" />
              Blocked
            </button>
          </div>
        </div>
          {mobile ? mobileView === 'thread' && createPortal(
            <div className="spellful-mobile-thread fixed inset-0 z-[60] flex w-full flex-col overflow-hidden bg-background">
              {messageLinkNotice}
              {!!keyError && <KeyRecovery userId={myId} error={keyError} onReady={() => setKeyRefresh(n => n + 1)} />}
              {threadPanel}
            </div>, document.body
          ) : threadPanel}

        </div>
      </div>

      {/* Compose modal removed — inline compose is now in the sidebar */}

      {/* Visit Site button removed per UX brief — was obstructing composer */}

      {/* Wallpaper picker modal removed — now inline in thread header */}

      {/* ── Blocked Members modal ── */}
      <BlockedMembersModal open={showBlockedMembers} onClose={() => setShowBlockedMembers(false)} onUnblocked={() => {
        void loadConversations(); void loadMessageRequests(); inboxChanged();
      }} />

      <Dialog open={reportingMsgId !== null} onOpenChange={open => { if (!open && !reportSubmitting) setReportingMsgId(null); }}>
        <DialogContent className="z-[81] max-h-[85dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl" overlayClassName="z-[80]">
          <DialogTitle className="font-serif">{reportDone ? 'Report submitted' : 'Report message'}</DialogTitle>
          <DialogDescription>{reportDone ? 'Our team will review the information you provided.' :
            'Moderators receive the message identifier, reason and notes. They cannot read encrypted text. Include only details you want to share.'}</DialogDescription>
          {reportDone ? (
            <Button onClick={() => setReportingMsgId(null)}>Done</Button>
          ) : (
            <>
              <label className="text-sm">Reason
                <select className="mt-1 block min-h-11 w-full rounded-xl border bg-muted px-3" value={reportReason}
                  onChange={event => setReportReason(event.target.value)}>
                  <option value="">Choose a reason</option>
                  <option value="harassment">Harassment or bullying</option>
                  <option value="hate_speech">Hate speech</option>
                  <option value="spam">Spam</option>
                  <option value="threats">Threats or violence</option>
                  <option value="sexual_content">Unwanted sexual content</option>
                  <option value="misinformation">Misinformation</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="text-sm">Additional details (optional)
                <textarea value={reportDetails} onChange={event => setReportDetails(event.target.value)}
                  rows={4} maxLength={500} className="mt-1 w-full rounded-xl border bg-muted p-3" />
              </label>
              {reportError && <p role="alert" className="text-sm text-destructive">{reportError}</p>}
              <Button disabled={!reportReason || reportSubmitting} onClick={() => void submitMessageReport()}>
                {reportSubmitting ? 'Submitting…' : 'Submit report'}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Create Group modal ── */}
      <Dialog open={showCreateGroup} onOpenChange={setShowCreateGroup}>
        <DialogContent className="z-[81] max-h-[90dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl" overlayClassName="z-[80]">
          <DialogTitle className="font-serif">New Group</DialogTitle>
          <DialogDescription>{groupDisclosure}</DialogDescription>
              <div className="p-5 flex flex-col gap-4 max-h-[70vh] overflow-y-auto">
                <p className="text-xs text-muted-foreground">Selected members will receive an invitation and choose whether to join.</p>
                {groupActionError && <p role="alert" className="text-sm text-destructive">{groupActionError}</p>}
                <div>
                  <label htmlFor="newGroupName" className="text-xs font-medium mb-1.5 block" style={{ color: 'hsl(var(--muted-foreground))' }}>Group name *</label>
                  <Input id="newGroupName"
                    value={newGroupName}
                    onChange={e => setNewGroupName(e.target.value)}
                    placeholder="e.g. Moon Circle"
                    maxLength={60}
                    style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}
                  />
                </div>
                <div>
                  <label htmlFor="newGroupDescription" className="text-xs font-medium mb-1.5 block" style={{ color: 'hsl(var(--muted-foreground))' }}>Description (optional)</label>
                  <Input id="newGroupDescription"
                    value={newGroupDescription}
                    onChange={e => setNewGroupDescription(e.target.value)}
                    placeholder="What's this group about?"
                    maxLength={200}
                    style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}
                  />
                </div>
                <div>
                  <label htmlFor="newGroupMemberSearch" className="text-xs font-medium mb-1.5 block" style={{ color: 'hsl(var(--muted-foreground))' }}>Invite members *</label>
                  <Input id="newGroupMemberSearch"
                    value={newGroupMemberSearch}
                    onChange={e => setNewGroupMemberSearch(e.target.value)}
                    placeholder="Search by name or username…"
                    style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}
                  />
                  {groupSearchStatus === 'loading' && <p role="status" className="text-sm">Searching…</p>}
                  {groupSearchStatus === 'empty' && <p role="status" className="text-sm">No more matches. Try part of a name or username.</p>}
                  {groupSearchStatus === 'error' && <p role="alert" className="text-sm">Search failed. Change the search to try again.</p>}
                  {newGroupMemberResults.length > 0 && (
                    <div className="mt-1 rounded-xl overflow-hidden" style={{ border: '1px solid hsl(var(--border))' }}>
                      {newGroupMemberResults.slice(0, 6).map(u => (
                        <button key={u.id}
                          onClick={() => { setPickedMembers(prev => [...prev, u]); setNewGroupMemberIds(prev => [...prev, u.id]); setNewGroupMemberSearch(''); setNewGroupMemberResults([]); }}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left hover:opacity-80 transition-opacity"
                          style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid hsl(var(--border) / 0.5)' }}>
                          <Avatar user={u} size={28} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate" style={{ color: 'hsl(var(--foreground))' }}>{u.name ?? u.username}</p>
                            {u.username && <p className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>@{u.username}</p>}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {newGroupMemberIds.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {newGroupMemberIds.map(id => {
                        const found = pickedMembers.find(u => u.id === id);
                        return (
                          <span key={id} className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium"
                            style={{ background: 'hsl(var(--primary) / 0.15)', color: 'hsl(var(--primary))', border: '1px solid hsl(var(--primary) / 0.3)' }}>
                            {found?.name ?? found?.username ?? id}
                            <button onClick={() => setNewGroupMemberIds(prev => prev.filter(i => i !== id))} aria-label="Remove">
                              <XIcon className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => void createGroup()}
                  disabled={!newGroupName.trim() || newGroupMemberIds.length === 0 || creatingGroup}
                  className="w-full py-3 rounded-2xl text-sm font-semibold transition-opacity disabled:opacity-50"
                  style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                  {creatingGroup ? 'Creating…' : 'Create group and invite'}
                </button>
              </div>
        </DialogContent>
      </Dialog>

      {/* ── Group Invitations modal ── */}
      <Dialog open={showGroupInvitations} onOpenChange={setShowGroupInvitations}>
        <DialogContent className="z-[81] max-h-[90dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl" overlayClassName="z-[80]">
          <DialogTitle className="font-serif">Group Invitations</DialogTitle>
          <DialogDescription>{groupDisclosure}</DialogDescription>
              <div className="p-4 flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
                {groupActionError && <p role="alert" className="text-sm text-destructive">{groupActionError}</p>}
                {loadingGroupInvitations ? (
                  <div className="flex justify-center py-8">
                    <span className="w-6 h-6 rounded-full border-2 border-current border-t-transparent animate-spin" style={{ color: 'hsl(var(--primary))' }} />
                  </div>
                ) : groupInvitations.length === 0 ? (
                  <p className="text-sm text-center py-8" style={{ color: 'hsl(var(--muted-foreground))' }}>No pending invitations</p>
                ) : groupInvitations.map(inv => (
                  <div key={inv.id} className="flex items-center gap-3 p-3 rounded-2xl" style={{ background: 'hsl(var(--muted))' }}>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ background: 'linear-gradient(135deg, hsl(var(--accent)) 0%, hsl(var(--primary)) 100%)' }}>
                      <Users className="w-4 h-4" style={{ color: 'hsl(var(--primary-foreground))' }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: 'hsl(var(--foreground))' }}>{inv.groupName}</p>
                      <p className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>
                        Invited by {inv.inviterName ?? inv.inviterUsername ?? 'a member'}
                      </p>
                    </div>
                    <div className="flex gap-1.5 flex-shrink-0">
                      <button disabled={!!invitePending}
                        onClick={() => void respondToGroupInvitation(inv.id, true)}
                        className="px-3 py-1.5 rounded-full text-xs font-semibold transition-opacity active:opacity-70"
                        style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}>
                        Join
                      </button>
                      <button disabled={!!invitePending}
                        onClick={() => void respondToGroupInvitation(inv.id, false)}
                        className="px-3 py-1.5 rounded-full text-xs font-medium transition-opacity active:opacity-70"
                        style={{ background: 'hsl(var(--muted-foreground) / 0.15)', color: 'hsl(var(--muted-foreground))' }}>
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── GroupThreadView ───────────────────────────────────────────────────────────

interface GroupThreadViewProps {
  group: GroupSummary | null;
  messages: GroupMessage[];
  members: GroupMember[];
  loading: boolean;
  myId: string;
  draft: string;
  setDraft: (v: string) => void;
  sending: boolean;
  sendError: string | null;
  onSend: () => void;
  onLeave: () => void;
  onClose: () => void;
  mobile?: boolean;
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onAtBottom: (value: boolean) => void;
}

function GroupThreadView({ group, messages, members, loading, myId, draft, setDraft, sending, sendError, onSend, onLeave, onClose, mobile, hasMore, loadingOlder, onLoadOlder, onAtBottom }: GroupThreadViewProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [showMembers, setShowMembers] = useState(false);

  const atBottom = useRef(true);
  const list = useRef<HTMLDivElement>(null);
  const previousHeight = useRef<number | null>(null);
  useEffect(() => {
    if (previousHeight.current !== null && list.current && !loadingOlder) {
      list.current.scrollTop += list.current.scrollHeight - previousHeight.current;
      previousHeight.current = null;
    } else if (atBottom.current && !loadingOlder) {
      bottomRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [messages.length, loadingOlder]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); }
  }

  const activeGroup = group;

  return (
    <div className={mobile ? 'flex flex-col h-full' : 'flex flex-col h-full'}>
      {/* Header */}
      <div className="flex-shrink-0 flex items-center gap-3 px-4 py-3"
        style={{
          paddingTop: mobile ? 'max(12px, env(safe-area-inset-top, 0px))' : undefined,
          borderBottom: '1px solid hsl(var(--border))',
          background: 'hsl(var(--card))',
        }}>
        <button onClick={onClose} className="flex items-center gap-0.5 -ml-1 py-1 pr-2 rounded-lg active:opacity-60 transition-opacity" aria-label="Back">
          <ArrowLeft className="w-5 h-5" style={{ color: 'hsl(var(--primary))' }} />
          {mobile && <span className="text-sm font-medium" style={{ color: 'hsl(var(--primary))' }}>Back</span>}
        </button>
        <button
          onClick={() => setShowMembers(v => !v)}
          className="flex-1 flex items-center gap-2.5 min-w-0 text-left"
          aria-label="View members">
          <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, hsl(var(--accent)) 0%, hsl(var(--primary)) 100%)' }}>
            {activeGroup?.avatarUrl ? (
              <img src={uploadedMediaUrl(activeGroup.avatarUrl)} alt={activeGroup.name} className="w-full h-full rounded-full object-cover" />
            ) : (
              <Users className="w-4 h-4" style={{ color: 'hsl(var(--primary-foreground))' }} />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate" style={{ color: 'hsl(var(--foreground))' }}>{activeGroup?.name ?? 'Group'}</p>
            <p className="text-xs truncate" style={{ color: 'hsl(var(--muted-foreground))' }}>{activeGroup?.memberCount ?? members.length} members</p>
          </div>
        </button>
        <button
          onClick={onLeave}
          className="flex-shrink-0 text-xs px-2.5 py-1 rounded-full transition-opacity active:opacity-70"
          style={{ color: 'hsl(var(--destructive))', border: '1px solid hsl(var(--destructive) / 0.3)' }}>
          Leave
        </button>
      </div>
      <p className="px-4 py-2 text-center text-xs text-muted-foreground">{groupDisclosure}</p>
      {/* Members panel */}
      <AnimatePresence>
        {showMembers && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden flex-shrink-0"
            style={{ borderBottom: '1px solid hsl(var(--border))', background: 'hsl(var(--muted))' }}>
            <div className="px-4 py-3">
              <p className="text-xs font-semibold mb-2" style={{ color: 'hsl(var(--muted-foreground))' }}>Members ({members.length})</p>
              <div className="flex flex-wrap gap-2">
                {members.map(m => (
                  <div key={m.userId} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs"
                    style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}>
                    <div className="w-4 h-4 rounded-full overflow-hidden flex-shrink-0"
                      style={{ background: 'hsl(var(--muted-foreground) / 0.3)' }}>
                      {m.image && <img src={uploadedMediaUrl(m.image)} alt={m.name ?? ''} className="w-full h-full object-cover" />}
                    </div>
                    <span style={{ color: 'hsl(var(--foreground))' }}>{m.name ?? m.username ?? 'Member'}</span>
                    {m.role === 'admin' && <span style={{ color: 'hsl(var(--primary))' }}>★</span>}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages */}
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2"
        onScroll={event => {
          const el = event.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 36;
          onAtBottom(atBottom.current);
        }}>
        {hasMore && <button className="shrink-0 py-2 text-sm text-primary" disabled={loadingOlder} onClick={() => {
          previousHeight.current = list.current?.scrollHeight ?? null;
          onLoadOlder();
        }}>{loadingOlder ? 'Loading…' : 'Load older messages'}</button>}
        {loading ? (
          <div className="flex flex-col gap-3 pt-4">
            {[1, 2, 3].map(i => (
              <div key={i} className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'} animate-pulse`}>
                <div className="h-10 rounded-3xl" style={{ width: `${35 + i * 12}%`, background: 'hsl(var(--muted))' }} />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <Users className="w-10 h-10 opacity-20" style={{ color: 'hsl(var(--muted-foreground))' }} />
            <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>No messages yet. Say hello! ✨</p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMine = msg.senderId === myId;
            const isSystem = !!msg.systemMessage;
            const isRich = isRichCard(msg.systemMessage);
            const prevMsg = idx > 0 ? messages[idx - 1] : undefined;
            const showDateSep = !prevMsg || new Date(msg.createdAt).toDateString() !== new Date(prevMsg.createdAt).toDateString();
            const showSender = !isMine && !isSystem && (!prevMsg || prevMsg.senderId !== msg.senderId);
            return (
              <React.Fragment key={msg.id}>
                {showDateSep && (
                  <div className="flex items-center gap-3 py-1">
                    <div className="flex-1 h-px" style={{ background: 'hsl(var(--border))' }} />
                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ color: 'hsl(var(--muted-foreground))', background: 'hsl(var(--muted))' }}>
                      {new Date(msg.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                    <div className="flex-1 h-px" style={{ background: 'hsl(var(--border))' }} />
                  </div>
                )}
                {isRich && msg.systemMessage ? (
                  <div className={isMine ? 'self-end' : 'self-start'} style={{ maxWidth: '78%' }}>
                    <RichMessageCard systemMessage={msg.systemMessage} isMine={isMine} />
                  </div>
                ) : isSystem ? (
                  <div className="text-center text-xs py-1" style={{ color: 'hsl(var(--muted-foreground))' }}>✨ {msg.systemMessage}</div>
                ) : (
                  <div className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    {showSender && (
                      <p className="text-xs mb-0.5 px-1" style={{ color: 'hsl(var(--muted-foreground))' }}>
                        {msg.senderName ?? msg.senderUsername ?? 'Member'}
                      </p>
                    )}
                    <div className={`max-w-[75%] px-3.5 py-2 rounded-3xl text-sm leading-relaxed ${isMine ? 'rounded-br-md' : 'rounded-bl-md'}`}
                      style={{
                        background: isMine ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                        color: isMine ? 'hsl(var(--primary-foreground))' : 'hsl(var(--foreground))',
                      }}>
                      {msg.deletedAt ? <em style={{ opacity: 0.6 }}>Message deleted</em> : msg.content}
                    </div>
                    <span className="text-xs mt-0.5 px-1" style={{ color: 'hsl(var(--muted-foreground))' }}>
                      {new Date(msg.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                    </span>
                  </div>
                )}
                {!isMine && !isSystem && !msg.deletedAt && (
                  <div className="self-start">
                    <PeerSafety userId={msg.senderId} targetType="group_message" targetId={msg.id} />
                  </div>
                )}
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="flex-shrink-0 px-4 py-3 flex items-center gap-2"
        style={{
          paddingBottom: mobile ? 'max(12px, env(safe-area-inset-bottom, 0px))' : undefined,
          borderTop: '1px solid hsl(var(--border))',
          background: 'hsl(var(--card))',
        }}>
        {sendError && (
          <p className="text-xs mb-1 w-full text-center" style={{ color: 'hsl(var(--destructive))' }}>{sendError}</p>
        )}

        <Input
          ref={inputRef}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="Message the group"
          maxLength={4000}
          placeholder="Message the group…"
          disabled={sending}
          className="flex-1 rounded-full text-sm"
          style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}
        />
        <button
          onClick={onSend}
          disabled={!draft.trim() || sending}
          className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 transition-opacity disabled:opacity-40"
          style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
          aria-label="Send">
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
