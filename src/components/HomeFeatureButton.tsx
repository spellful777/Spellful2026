import type { ReactNode } from 'react';
import { ChevronRight, Lock } from 'lucide-react';
import { Link } from 'react-router';
import { recordHomepageMetric } from '@/lib/academy-metrics';
import './HomeFeatureButton.css';

interface HomeFeatureButtonProps {
  to: string;
  label: string;
  icon: ReactNode;
  requiresAccount?: boolean;
  description?: string;
}

/** Public homepage shortcuts use the same surface, type and press glow as member controls. */
export default function HomeFeatureButton({
  to, label, icon, requiresAccount = false, description,
}: HomeFeatureButtonProps) {
  const destination = requiresAccount
    ? `/signup?from=homepage&redirect=${encodeURIComponent(to)}`
    : to;

  return (
    <Link
      to={destination}
      className="home-social-surface coven-press home-feature-button"
      onClick={requiresAccount ? () => recordHomepageMetric('home-signup-click') : undefined}
    >
      <span className="home-feature-button__icon" aria-hidden="true">{icon}</span>
      <span className="home-feature-button__label">
        {label}
        {description && <span className="sr-only"> — {description}</span>}
        {requiresAccount && <span className="sr-only"> — create a free account</span>}
      </span>
      {requiresAccount
        ? <Lock className="home-feature-button__affordance" aria-hidden="true" />
        : <ChevronRight className="home-feature-button__affordance" aria-hidden="true" />}
    </Link>
  );
}
