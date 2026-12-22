import { useState } from 'react';
import { commentUrl } from '@/lib/comment-links';

export function CommentLinkPreview({ text, onRemove }: { text: string; onRemove?: () => void }) {
  const url = commentUrl(text);
  const [active, setActive] = useState('');
  const [result, setResult] = useState<{href: string; title: string} | null>(null);
  if (!url) return null;
  const href = url.href;
  const metadata = result?.href === href ? result : null;
  async function loadTitle() {
    setActive(href);
    try {
      const response = await fetch('/api/community/comment-link-preview?' + new URLSearchParams({ url: href }));
      const data = response.ok ? await response.json() : null;
      setResult({href, title: data?.title || 'Preview unavailable'});
    } catch { setResult({href, title: 'Preview unavailable'}); }
    finally { setActive(''); }
  }
  return <div className="flex min-w-0 flex-wrap items-center gap-2">
    <a href={href} target="_blank" rel="noopener noreferrer" className="spark-comment-link flex-1 items-center">
      <div className="grid min-w-0">
        {metadata?.title && <span role="status" className="font-semibold">{metadata.title}</span>}
        <span>{url.hostname}</span>
      </div>
    </a>
    {!metadata && <button type="button" disabled={!!active} className="min-h-11 text-xs underline" onClick={loadTitle}>
      {active === href ? 'Loading…' : 'Load page title'}
    </button>}
    {onRemove && <button type="button" className="min-h-11 px-2 text-xs" onClick={onRemove}>Remove preview</button>}
  </div>;
}
