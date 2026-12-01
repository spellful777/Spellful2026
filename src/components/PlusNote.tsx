import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useEntitlement } from '@/lib/use-plus-entitlement';

export function PlusLink({ children = 'Spellful Plus' }: { children?: ReactNode }) {
  return (
    <Link to="/plus" className="rounded-sm text-primary underline decoration-primary/50 underline-offset-4 hover:decoration-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
      {children}
    </Link>
  );
}

export function PlusNote({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { canExplorePlus } = useEntitlement();
  if (!canExplorePlus) return null;

  return <p className={`text-sm leading-relaxed text-muted-foreground ${className}`}>{children}</p>;
}
