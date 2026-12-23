import { Facebook, Instagram } from 'lucide-react';
import { getSameAsUrls } from '@/lib/organization-json-ld';

const profiles = getSameAsUrls();
const networks = [
  {
    name: 'Facebook',
    href: profiles.find(url => url.startsWith('https://www.facebook.com/')),
    icon: <Facebook size={16} />,
  },
  {
    name: 'Instagram',
    href: profiles.find(url => url.startsWith('https://www.instagram.com/')),
    icon: <Instagram size={16} />,
  },
  {
    name: 'TikTok',
    href: profiles.find(url => url.startsWith('https://www.tiktok.com/')),
    icon: (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
        <path d="M16.6 0c.3 2.6 1.8 4.1 4.4 4.3v3.6a8.7 8.7 0 0 1-4.4-1.4v8.2c0 4.4-2.6 7.3-6.8 7.3a6.6 6.6 0 0 1-6.8-6.6c0-4 3-6.7 7.2-6.6v3.7c-2.4-.2-3.6 1-3.6 2.9 0 1.7 1.4 3 3.1 3 1.8 0 3.2-1.3 3.2-3.9V0z" />
      </svg>
    ),
  },
];

export default function FooterSocialLinks() {
  return (
    <nav aria-label="Follow Spellful" className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-6">
      {networks.map(({ name, href, icon }) => href && (
        <a
          key={name}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Follow Spellful on ${name} (opens in a new tab)`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-sans text-xs font-medium text-accent underline-offset-4 hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span aria-hidden="true" className="text-primary">{icon}</span>
          {name}
        </a>
      ))}
    </nav>
  );
}
