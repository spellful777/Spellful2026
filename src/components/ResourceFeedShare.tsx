import { ReadingFeedShare } from './ReadingFeedShare';
export function ResourceFeedShare({ path, title, label = 'Share to feed' }: { path: string; title: string; label?: string }) {
  return <ReadingFeedShare reading={{ type:'resource', path, title:title.trim().slice(0,160) }} label={label} />;
}
