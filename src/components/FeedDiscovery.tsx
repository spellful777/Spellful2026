import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import FeedProfilePreview from './FeedProfilePreview';
import FollowMember from './FollowMember';
import { OfficialAccountBadge } from './OfficialAccountBadge';
import type { Person } from '@/lib/people-discovery';
import { guestDismissed } from './PeopleDiscovery';
import { uploadedMediaUrl } from '@/lib/native-api';
import { profileAvatar, STARTER_AVATAR } from '@/lib/default-avatars';

type Topic = { label: string; posts: number; href: string };

function useDiscoveryList<T>(url: string, field: string) {
  const [rows, setRows] = useState<T[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    fetch(url, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!Array.isArray(data[field])) throw Error();
      if (!controller.signal.aborted) { setRows(data[field]); setStatus('ready'); }
    }).catch(() => { if (!controller.signal.aborted) setStatus('failed'); });
    return () => controller.abort();
  }, [url, field, attempt]);
  return { rows, status, retry: () => setAttempt(a => a + 1) };
}

export default function FeedDiscovery({ viewer }: { viewer?: string }) {
  const people = useDiscoveryList<Person>('/api/community/people?tab=suggested&limit=3' + (viewer ? '&member=1' : ''), 'people');
  const suggestions = people.rows.filter(person => viewer || (!!person.username && !guestDismissed(person.id)));
  const topics = useDiscoveryList<Topic>('/api/community/trending-topics', 'topics');
  const showPeople = suggestions.length > 0 || people.status === 'failed';
  const showTopics = topics.rows.length > 0 || topics.status === 'failed';
  if (!showPeople && !showTopics) return people.status === 'ready' && topics.status === 'ready'
    ? <aside className="feed-discovery" aria-label="Community discovery">
      <Link className="inline-flex min-h-11 items-center text-primary underline" to="/community/discover?tab=interests">Find people by interest</Link>
    </aside> : null;
  return <aside className="feed-discovery" aria-label="Community discovery">
    {showPeople && <section aria-labelledby="suggested-heading">
      <div className="discovery-title"><h2 id="suggested-heading">Suggested people</h2><Link to={viewer ? "/community/discover" : "/login?redirect=%2Fcommunity%2Fdiscover"}>See all</Link></div>
      {suggestions.map(person => <div className="discovery-person" key={person.id}>
        <FeedProfilePreview className="discovery-identity" slug={person.username || '~' + person.id} name={viewer ? person.name || person.username || 'Member' : '@' + person.username} official={person.authorOfficial}>
          <img alt="" width="36" height="36" src={uploadedMediaUrl(profileAvatar(person.image))} loading="lazy"
            onError={event => { if (event.currentTarget.getAttribute('src') !== STARTER_AVATAR.src) event.currentTarget.src = STARTER_AVATAR.src; }} />
          <span><strong>{viewer ? person.name || person.username || 'Member' : '@' + person.username}<OfficialAccountBadge official={person.authorOfficial} /></strong>
            <small>{person.reason}</small></span>
        </FeedProfilePreview>
        <FollowMember author={person.id} name={viewer ? person.name || person.username || 'member' : '@' + person.username} initial={person.following} />
      </div>)}
      {people.status === 'failed' ? <button onClick={people.retry}>Retry suggestions</button> : null}
    </section>}
    {showTopics && <section aria-labelledby="trending-heading">
      <div className="discovery-title"><h2 id="trending-heading">Trending topics</h2><small>This week</small></div>
      {topics.rows.length > 0 && <ul className="discovery-topics">{topics.rows.map(topic =>
        <li key={topic.href}><Link to={topic.href}>{topic.label}<small>{topic.posts} {topic.posts === 1 ? 'post' : 'posts'}</small></Link></li>)}</ul>}
      {topics.status === 'failed' ? <button onClick={topics.retry}>Retry topics</button> : null}
    </section>}
  </aside>;
}
