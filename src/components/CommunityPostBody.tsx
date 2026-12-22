import { COMMENT_URLS } from '@/lib/comment-links';
import { createElement, type ReactNode } from 'react';
import { Link } from 'react-router';
import FeedProfilePreview from './FeedProfilePreview';
import { parseFragment, type DefaultTreeAdapterTypes } from 'parse5';
import { normalizeUsername } from '@/lib/username-rules';
import { allowsMentionsInTag, COMMUNITY_DISCARDED_TAGS, communityMentionsInText, isOwlHandle } from '@/lib/community-mentions';
import { OWL_HANDLE } from '@/lib/owl-identity';

const ALLOWED = new Set([
  'p', 'br', 'strong', 'em', 'u', 's', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr', 'a', 'span', 'div', 'section', 'details', 'summary',
]);
function renderMentions(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of communityMentionsInText(text)) {
    const username = match[1];
    parts.push(text.slice(start, match.index));
    parts.push(<FeedProfilePreview key={match.index} slug={isOwlHandle(username) ? OWL_HANDLE : normalizeUsername(username)} name={match[0]} className="text-primary">{match[0]}</FeedProfilePreview>);
    start = match.index + match[0].length;
  }
  return parts.length ? [...parts, text.slice(start)] : text;
}

function safeHref(raw: string | undefined): string | undefined {
  const value = raw?.trim();
  if (!value || /[\\ \p{Cc}]/u.test(value)) return undefined;
  if (value.startsWith('#') || (value.startsWith('/') && !value.startsWith('//'))) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch { /* Invalid destination */ }
  return undefined;
}

function renderTags(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(/(?<![\p{L}\p{N}_/#])#[\p{L}\p{N}][\p{L}\p{N}\p{M}_]*/gu)) {
    parts.push(renderMentions(text.slice(start, match.index)));
    // Inline hashtags live in the text, unlike the separate topic/tag fields.
    parts.push(<Link key={match.index} to={'/community/search?q=' + encodeURIComponent(match[0])}>{match[0]}</Link>);
    start = match.index + match[0].length;
  }
  return parts.length ? [...parts, renderMentions(text.slice(start))] : renderMentions(text);
}

function renderCommentText(text: string, linkTags: boolean): ReactNode {
  const inlineText = linkTags ? renderTags : renderMentions;
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(COMMENT_URLS)) {
    const href = match[0].replace(/[.,!?;)]+$/, '');
    if (!safeHref(href)) continue;
    parts.push(inlineText(text.slice(start, match.index)));
    parts.push(<a key={match.index} href={href} target="_blank" rel="noopener noreferrer">{href}</a>);
    start = match.index + href.length;
  }
  return parts.length ? [...parts, inlineText(text.slice(start))] : inlineText(text);
}

type InlineRenderer = (text: string) => ReactNode;

function renderNode(node: DefaultTreeAdapterTypes.ChildNode, key: number, inline: InlineRenderer | null): ReactNode {
  if ('value' in node && node.nodeName === '#text') {
    return inline ? inline(node.value) : node.value;
  }
  if (!('tagName' in node) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return null;
  const tag = node.tagName;
  if (COMMUNITY_DISCARDED_TAGS.has(tag)) return null;
  const children = node.childNodes.map((child, index) =>
    renderNode(child, index, allowsMentionsInTag(tag) ? inline : null));
  if (!ALLOWED.has(tag)) return children;
  if (tag === 'br' || tag === 'hr') return createElement(tag, { key });

  if (tag === 'a') {
    const href = safeHref(node.attrs.find(attr => attr.name === 'href')?.value);
    return href ? <a key={key} href={href}>{children}</a> : <span key={key}>{children}</span>;
  }

  return createElement(tag, { key }, children);
}

type BodyProps = ({ html: string; text?: never } | { text: string; html?: never }) & {
  autoLink?: boolean;
  permalink?: boolean | 'reply';
};

export function CommunityPostBody({ html, text, autoLink = false, permalink = false }: BodyProps) {
  const inline: InlineRenderer = autoLink || permalink
    ? value => renderCommentText(value, !!permalink)
    : renderMentions;
  const body = text !== undefined
    ? inline(text)
    : parseFragment(html).childNodes.map((node, key) => renderNode(node, key, inline));
  if (permalink) {
    const typography = permalink === 'reply' ? 'text-[15px] leading-normal' : 'text-[17px] leading-relaxed sm:text-[19px]';
    return (
      <div className={'min-w-0 whitespace-pre-wrap text-foreground [overflow-wrap:anywhere] ' + typography
        + ' [&_a]:text-primary [&_a:hover]:underline [&_p+p]:mt-2 [&_pre]:overflow-x-auto'
        + ' [&_ul]:list-disc [&_ol]:list-decimal [&_li]:ms-5 [&_blockquote]:border-l-2 [&_blockquote]:pl-3'
        + ' [&_section]:mt-3 [&_section]:rounded-2xl [&_section]:border [&_section]:p-3 [&_summary]:cursor-pointer'}>
        {body}
      </div>
    );
  }
  return (
    <div className="prose prose-invert prose-sm max-w-none break-words text-foreground/90 leading-relaxed
      prose-headings:font-heading prose-headings:text-foreground
      prose-a:text-primary prose-a:no-underline hover:prose-a:underline
      prose-code:bg-muted prose-code:px-1 prose-code:rounded prose-code:text-accent
      prose-blockquote:border-l-primary prose-blockquote:text-muted-foreground">
      {body}
    </div>
  );
}
