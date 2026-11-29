import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import type { SharedReading } from '@/lib/shared-reading';

export default function ReadingShareActions({
  reading,
  followUpPostId,
}: {
  reading: SharedReading;
  followUpPostId?: number;
}) {
  if (followUpPostId) {
    return (
      <Button asChild>
        <Link to={`/community/new?followUp=${followUpPostId}`} state={{ reading }}>
          Attach to follow-up
        </Link>
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button asChild>
        <Link to="/community/new" state={{ reading }}>
          Share to Coven feed
        </Link>
      </Button>
      <Button asChild variant="outline">
        <Link to="/community/new?destination=group" state={{ reading }}>
          Post to a group
        </Link>
      </Button>
    </div>
  );
}
