import { feedViewOptions, homeFeedViews } from '@/lib/home-feed';

export function FeedRankingDetails() {
  return (
    <div className="space-y-2 text-sm text-muted-foreground">
      {feedViewOptions.map((view) => <p key={view}><strong>{homeFeedViews[view].label}.</strong> {homeFeedViews[view].description}</p>)}
      <p>Every view respects post visibility, forum and Circle memberships, and blocks.</p>
    </div>
  );
}
