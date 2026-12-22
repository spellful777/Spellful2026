/**
 * /plus — Spellful Plus
 * Premium redesign: deep midnight purple, antique gold, lavender.
 * Sections: Hero → Features → Free vs Plus → Pricing → FAQ → Closing invitation.
 */
import { useId, useState, useEffect, useRef } from 'react';
import { Helmet } from '@dr.pogodin/react-helmet';
import { Link, useNavigate } from 'react-router';
import { motion, AnimatePresence } from 'motion/react';
import { Camera, Check, ChevronDown, ChevronUp, Sparkles, RotateCcw, Lock, ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth/auth-client';
import { useEntitlement } from '@/lib/use-plus-entitlement';
import { plus } from 'virtual:content';
import { ContentListContext } from '@airo/content';
import { Capacitor } from '@capacitor/core';
import { fetchPlusProduct, purchasePlus, restorePurchases, retryUnfinishedPurchases } from '@/lib/storekit';
import AvatarWithFrame from '@/components/AvatarWithFrame';

const pricing = plus.pricing ?? {
  price: '$4.99',
  name: 'Spellful Plus',
  primaryCta: 'Subscribe to Plus',
  secondaryCta: 'Maybe later',
  billingNote: 'Apple bills your account monthly. Your subscription renews automatically unless you cancel at least 24 hours before the next billing date.',
};

const meta = (plus as { meta?: { title: string; description: string } }).meta ?? {
  title: 'Spellful Plus — Make the Magic Yours',
  description: 'Personalize your profile with your own photo, curated banners and accent colors.',
};

const whyFree = (plus as { whyFree?: { heading: string; body: string } }).whyFree ?? {
  heading: 'Why is so much free?',
  body: 'Spellful believes spiritual education should be accessible to everyone. Plus supports the platform so we can keep the core experience free for all.',
};

const faqItems = (plus as { faq?: { id: string; question: string; answer: string }[] }).faq ?? [];

// ── Celestial divider ──────────────────────────────────────────────────────────

function CelestialDivider() {
  return (
    <div className="flex items-center justify-center gap-3 my-2" aria-hidden="true">
      <div className="h-px flex-1 max-w-16" style={{ background: 'hsl(var(--primary) / 0.25)' }} />
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path d="M8 1l1.2 3.6L13 5.5l-2.8 2.7.7 3.8L8 10.2 5.1 12l.7-3.8L3 5.5l3.8-.9L8 1z"
          fill="hsl(var(--primary))" opacity="0.7" />
      </svg>
      <div className="h-px flex-1 max-w-16" style={{ background: 'hsl(var(--primary) / 0.25)' }} />
    </div>
  );
}

// ── Supporter badge icon ───────────────────────────────────────────────────────

function SupporterBadgeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"
      style={{ display: 'inline-block', verticalAlign: 'middle' }}>
      <path d="M12 3C7.03 3 3 7.03 3 12s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5S12.83 18 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c.83 0 1.5-.67 1.5-1.5S12.83 3 12 3z"
        fill="hsl(var(--primary))" opacity="0.9" />
      <path d="M18 2l.75 2.25L21 5l-2.25.75L18 8l-.75-2.25L15 5l2.25-.75L18 2z"
        fill="hsl(var(--primary))" />
      <path d="M21 10l.4 1.2 1.2.4-1.2.4L21 13l-.4-1.2-1.2-.4 1.2-.4L21 10z"
        fill="hsl(var(--accent))" />
    </svg>
  );
}

// ── Feature tab data ───────────────────────────────────────────────────────────

const FEATURE_TABS = [
  { id: 'profile', icon: '✦', label: 'Your Own Photo', headline: 'Put yourself in the picture.', body: 'Upload your own profile photo from your phone or computer with Spellful Plus.', detail: 'Your saved photo appears on your profile and beside your posts, replies and messages. Choose additional curated Spellful banners to complete your look.' },
  { id: 'banner', icon: '✦', label: 'Profile Banners', headline: 'Choose a backdrop.', body: 'Select a curated Spellful banner in Profile Studio.', detail: 'Try the banner preview below.' },
  { id: 'accent', icon: '✦', label: 'Profile Accents', headline: 'A little color, uniquely yours.', body: 'Choose a curated accent color for your member profile.', detail: 'Preview the available colors below.' },
  { id: 'badge', icon: '✦', label: 'Supporter Badge', headline: 'Support independent spiritual education.', body: 'Choose whether to display your supporter badge.', detail: 'Always optional, never a requirement to participate.' },
] as const;

// ── Profile Studio Preview ─────────────────────────────────────────────────────

const PREVIEW_BANNERS: ReadonlyArray<{ id: string; label: string; free: boolean; gradient: string; image?: string }> = [
  { id: 'spellful-default', label: 'Spellful Default', free: true,  gradient: '', image: '/airo-assets/images/profile-covers/spellful-default' },
  { id: 'midnight',  label: 'Midnight',        free: false, gradient: '', image: '/airo-assets/images/profile-covers/midnight' },
  { id: 'aurora',    label: 'Aurora',          free: false, gradient: '', image: '/airo-assets/images/profile-covers/aurora' },
  { id: 'ember',     label: 'Ember',           free: false, gradient: '', image: '/airo-assets/images/profile-covers/ember' },
  { id: 'forest',    label: 'Forest',          free: false, gradient: '', image: '/airo-assets/images/profile-covers/forest' },
  { id: 'cosmos',    label: 'Cosmos',          free: false, gradient: '', image: '/airo-assets/images/profile-covers/cosmos' },
  { id: 'rose', label: 'Rose Mist',       free: false, gradient: '', image: '/airo-assets/images/profile-covers/rose-mist' },
  { id: 'free',      label: 'Default',         free: true,  gradient: 'linear-gradient(135deg, hsl(248 41% 10%) 0%, hsl(251 39% 14%) 100%)' },
];

const PREVIEW_ACCENTS = [
  { id: 'gold',     varName: '--preview-accent-gold',     free: false },
  { id: 'lavender', varName: '--preview-accent-lavender', free: false },
  { id: 'rose',     varName: '--preview-accent-rose',     free: false },
  { id: 'sage',     varName: '--preview-accent-sage',     free: false },
  { id: 'free',     varName: '--preview-accent-free',     free: true  },
] as const;

export function ProfileStudioPreview({ isSubscribed, isSignedIn, membershipLoading = false, canExplorePlus = true }: {
  isSubscribed: boolean;
  isSignedIn: boolean;
  membershipLoading?: boolean;
  canExplorePlus?: boolean;
}) {
  const [banner, setBanner] = useState<string>('spellful-default');
  const [accentId, setAccentId] = useState<string>('free');
  const [activeTab, setActiveTab] = useState<'photo' | 'banner' | 'accent'>('photo');

  const currentBanner = PREVIEW_BANNERS.find((b) => b.id === banner) ?? PREVIEW_BANNERS[PREVIEW_BANNERS.length - 1];
  const currentAccent = PREVIEW_ACCENTS.find((a) => a.id === accentId) ?? PREVIEW_ACCENTS[4];

  const accentCss = `hsl(var(${currentAccent.varName}))`;
  const accentAlpha = (opacity: number) => `hsl(var(${currentAccent.varName}) / ${opacity})`;

  const isPlus = activeTab === 'photo' || !currentBanner.free || !currentAccent.free;

  return (
    <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid hsl(var(--primary) / 0.25)', background: 'hsl(var(--card))' }}>
      {/* Mock profile card */}
      <div className="relative">
        {/* Banner */}
        <AnimatePresence mode="wait">
          <motion.div
            key={banner}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="h-28 w-full relative overflow-hidden flex items-center justify-center"
            style={currentBanner.image ? undefined : { background: currentBanner.gradient }}
          >
            {currentBanner.image && (
              <img
                src={currentBanner.image}
                alt="Spellful banner preview"
                className="absolute inset-0 w-full h-full object-cover"
                loading="lazy"
              />
            )}

          </motion.div>
        </AnimatePresence>

        {/* Photo entry stays visible alongside the profile preview. */}
        <div className="absolute left-5 -bottom-8">
          <AvatarWithFrame src={undefined} size={64} alt="Preview avatar" />
          <button
            type="button"
            onClick={() => setActiveTab('photo')}
            aria-label="See custom profile photo uploads"
            className="absolute -right-4 -bottom-1 flex h-11 w-11 items-center justify-center rounded-full border-4 border-card bg-primary text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Plus badge indicator */}
        <AnimatePresence>
          {isPlus && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="absolute top-3 right-3 flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium"
              style={{ background: 'hsl(var(--primary) / 0.9)', color: 'hsl(var(--primary-foreground))' }}
            >
              <SupporterBadgeIcon size={10} />
              Plus
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Profile info */}
      <div className="px-5 pt-10 pb-5">
        <div className="flex items-center gap-2 mb-1">
          <span className="font-bold text-sm" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
            @moonwitch
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'hsl(var(--muted))', color: 'hsl(var(--muted-foreground))' }}>
            she/her
          </span>
        </div>
        <p className="text-xs mb-3" style={{ color: 'hsl(var(--muted-foreground))' }}>
          Lunar witch · Crystal healer · Tarot reader ✨
        </p>

        {/* Accent-colored tags */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {['Moon Magic', 'Crystals', 'Tarot'].map((tag) => (
            <motion.span
              key={tag}
              animate={{ borderColor: accentAlpha(0.4), color: accentCss, background: accentAlpha(0.12) }}
              transition={{ duration: 0.3 }}
              className="text-xs px-2.5 py-0.5 rounded-full border"
            >
              {tag}
            </motion.span>
          ))}
        </div>

        {/* Action buttons styled with accent */}
        <div className="flex gap-2">
          <motion.button
            animate={{ background: accentCss, color: 'hsl(var(--foreground))' }}
            transition={{ duration: 0.3 }}
            className="flex-1 py-1.5 rounded-lg text-xs font-medium"
          >
            Add to Coven
          </motion.button>
          <button className="flex-1 py-1.5 rounded-lg text-xs font-medium border"
            style={{ borderColor: 'hsl(var(--border))', color: 'hsl(var(--muted-foreground))' }}>
            Message
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="border-t px-5 py-4 space-y-4" style={{ borderColor: 'hsl(var(--border))' }}>
        {/* Tab selector */}
        <div className="flex gap-1 p-1 rounded-xl" role="group" aria-label="Profile preview options" style={{ background: 'hsl(var(--muted))' }}>
          {(['photo', 'banner', 'accent'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={activeTab === t}
              aria-controls={`profile-preview-${t}`}
              onClick={() => setActiveTab(t)}
              className="min-h-11 min-w-0 flex-1 rounded-lg px-2 py-2 text-sm font-medium transition-all capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              style={{
                background: activeTab === t ? 'hsl(var(--card))' : 'transparent',
                color: activeTab === t ? 'hsl(var(--foreground))' : 'hsl(var(--muted-foreground))',
              }}
            >
              {t === 'photo' ? 'Photo' : t === 'banner' ? 'Banner' : 'Accent'}
            </button>
          ))}
        </div>

        {activeTab === 'photo' && (
          <div id="profile-preview-photo" className="space-y-3">
            <div className="flex items-center gap-2">
              <Camera className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <h3 className="text-base font-semibold">Your own profile photo</h3>
              <span className="ml-auto rounded-full bg-primary/15 px-2 py-1 text-xs font-medium text-primary">Plus</span>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Choose a photo from your phone or computer. Your saved avatar follows you across your profile, posts, replies and messages.
            </p>
            {membershipLoading ? (
              <Button type="button" disabled className="min-h-11 w-full">Checking membership…</Button>
            ) : isSubscribed ? (
              <Button asChild className="min-h-11 w-full">
                <Link to="/account/profile#profile-picture"><Camera className="mr-2 h-4 w-4" aria-hidden="true" />Upload your photo</Link>
              </Button>
            ) : isSignedIn && !canExplorePlus ? (
              <>
                <p role="status" className="text-sm text-muted-foreground">Your membership could not be checked. Open Profile Studio to try again.</p>
                <Button asChild className="min-h-11 w-full"><Link to="/account/profile#profile-picture">Open Profile Studio</Link></Button>
              </>
            ) : (
              <>
                <Button asChild className="min-h-11 w-full">
                  <a href="#plus-membership"><Lock className="mr-2 h-4 w-4" aria-hidden="true" />Unlock photo uploads</a>
                </Button>
                {!isSignedIn && (
                  <Link className="flex min-h-11 items-center justify-center text-center text-sm text-primary underline underline-offset-4" to="/login?redirect=%2Faccount%2Fprofile%23profile-picture">
                    Already a Plus member? Sign in
                  </Link>
                )}
              </>
            )}
            <p className="text-sm leading-relaxed text-muted-foreground">Free members can choose from all nine Spellful avatars.</p>
          </div>
        )}

        {/* Banner picker */}
        {activeTab === 'banner' && (
          <div id="profile-preview-banner" className="flex gap-2 flex-wrap">
            {PREVIEW_BANNERS.map((b) => (
              <button
                key={b.id}
                onClick={() => setBanner(b.id)}
                title={b.label}
                className="relative w-10 h-7 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary overflow-hidden flex items-center justify-center"
                style={{
                  background: b.image ? undefined : b.gradient,
                  outline: banner === b.id ? `2px solid ${accentCss}` : '2px solid transparent',
                  outlineOffset: '2px',
                }}
              >

                {/* Photo banner swatch — show actual image thumbnail */}
                {b.image && (
                  <>
                    <img src={b.image} alt={b.label} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                    <span className="absolute inset-0 flex items-center justify-center"
                      style={{ background: 'hsl(var(--background) / 0.35)' }}>
                      <ImageIcon className="w-3 h-3" style={{ color: 'hsl(var(--foreground))' }} />
                    </span>
                  </>
                )}
                {!b.free && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center"
                    style={{ background: 'hsl(var(--primary))' }}>
                    <Lock className="w-2 h-2" style={{ color: 'hsl(var(--primary-foreground))' }} />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Accent picker */}
        {activeTab === 'accent' && (
          <div id="profile-preview-accent" className="flex gap-2 flex-wrap">
            {PREVIEW_ACCENTS.map((a) => (
              <button
                key={a.id}
                onClick={() => setAccentId(a.id)}
                title={a.id}
                className="relative w-8 h-8 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                style={{
                  background: `hsl(var(${a.varName}))`,
                  outline: accentId === a.id ? `2px solid hsl(var(${a.varName}))` : '2px solid transparent',
                  outlineOffset: '3px',
                }}
              >
                {!a.free && (
                  <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full flex items-center justify-center"
                    style={{ background: 'hsl(var(--primary))' }}>
                    <Lock className="w-2 h-2" style={{ color: 'hsl(var(--primary-foreground))' }} />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

      </div>
    </div>
  );
}

// ── Purchase CTA block ─────────────────────────────────────────────────────────

const subscriptionsUrl = 'https://apps.apple.com/account/subscriptions';
const playSubscriptionsUrl = 'https://play.google.com/store/account/subscriptions?sku=com.spellful.plus.monthly&package=com.spellful.app';

function PurchaseCta({
  signedIn, checking, canExplore, onRetry, loadingPrice,
  isSubscribed, isNative, purchasing, restoring, purchaseError,
  displayPrice, onPurchase, onRestore, playMembership, storeName,
}: {
  signedIn: boolean;
  checking: boolean;
  canExplore: boolean;
  loadingPrice: boolean;
  onRetry: () => void;
  isSubscribed: boolean;
  isNative: boolean;
  purchasing: boolean;
  restoring: boolean;
  purchaseError: string | null;
  displayPrice: string;
  onPurchase: () => void;
  onRestore: () => void;
  playMembership: boolean;
  storeName: string;
}) {
  const navigate = useNavigate();
  const priceHint = useId();
  const membershipUnavailable = signedIn && !canExplore;
  if (isSubscribed) {
    return (
      <div className="flex flex-col items-center gap-3">
        <div className="flex items-center gap-2 px-5 py-2.5 rounded-full border"
          style={{ borderColor: 'hsl(var(--primary) / 0.4)', background: 'hsl(var(--primary) / 0.08)' }}>
          <SupporterBadgeIcon size={16} />
          <span className="text-sm font-medium" style={{ color: 'hsl(var(--primary))' }}>
            You're a Plus member
          </span>
        </div>
        <a href={playMembership ? playSubscriptionsUrl : subscriptionsUrl} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center min-h-11 text-sm text-primary underline underline-offset-4">
          Manage subscription with {playMembership ? 'Google Play' : 'Apple'}
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {!isNative ? (
        <p className="text-sm text-muted-foreground">Subscriptions are available in the Spellful iOS and Android apps.</p>
      ) : signedIn && checking ? (
        <p role="status" className="text-sm text-muted-foreground">Checking membership…</p>
      ) : membershipUnavailable || !displayPrice ? (
        <div className="text-sm text-muted-foreground">
          <p role="status">{membershipUnavailable ? 'Could not check your membership.' : loadingPrice ? `Loading ${storeName} price…` : 'Store price unavailable'}</p>
          {!loadingPrice && <Button variant="ghost" onClick={onRetry} disabled={restoring}>Try again</Button>}
        </div>
      ) : (
        <Button
          aria-label="Subscribe to Spellful Plus"
          aria-describedby={priceHint}
          onClick={signedIn ? onPurchase : () => navigate('/login?redirect=%2Fplus')}
          disabled={purchasing || restoring}
          className="min-h-11 h-auto px-5 py-3 text-base font-semibold rounded-full whitespace-normal"
          style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
        >
          <Sparkles className="w-4 h-4 mr-2" />
          {purchasing ? 'Processing…' : `Subscribe for ${displayPrice}/month`}
        </Button>
      )}

      {isNative && (
        <p id={priceHint} className="text-sm text-muted-foreground max-w-xs">
          {displayPrice && <span className="sr-only">{displayPrice} per month. </span>}
          {!signedIn && <Link className="underline underline-offset-4" to="/login?redirect=%2Fplus">Sign in to subscribe or restore purchases</Link>}
        </p>
      )}

      {purchaseError && (
        <p role="status" className="text-sm text-destructive text-center max-w-xs">{purchaseError}</p>
      )}

      <div className="flex flex-col sm:flex-row items-center gap-3 mt-1">
        <Button asChild variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground text-sm">
          <Link to="/">{pricing.secondaryCta}</Link>
        </Button>
        {isNative && signedIn && (
          <Button variant="ghost" size="sm" onClick={onRestore} disabled={restoring || purchasing || checking}
            className="text-muted-foreground hover:text-foreground text-sm">
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            {restoring ? 'Restoring…' : 'Restore Purchases'}
          </Button>
        )}
      </div>

      {isNative && (
        <div className="text-xs text-muted-foreground leading-relaxed max-w-sm">
          <p>Spellful Plus · Monthly subscription</p>
          <p>{storeName === 'Google Play' ? 'Google Play bills your subscription monthly. Manage renewal and cancellation in Google Play.' : pricing.billingNote}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 underline underline-offset-4">
            <Link to="/terms">Terms of Use</Link>
            <Link to="/privacy">Privacy Policy</Link>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function PlusPage() {
  const { session } = useSession();
  const { data: entitlement, isLoading: membershipLoading, canExplorePlus, refetch: refetchEntitlement } = useEntitlement();
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const platform = Capacitor.getPlatform();
  const isNative = platform === 'ios' || platform === 'android';
  const storeName = platform === 'android' ? 'Google Play' : 'Apple';
  const playMembership = entitlement?.environment?.startsWith('GooglePlay') === true;
  const [displayPrice, setDisplayPrice] = useState<string>(isNative ? '' : pricing.price);
  const [loadingPrice, setLoadingPrice] = useState(isNative);
  const [priceAttempt, setPriceAttempt] = useState(0);
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [activeFeature, setActiveFeature] = useState<string>('profile');
  const busy = useRef(false);

  useEffect(() => {
    if (!session?.user?.id) return;
    retryUnfinishedPurchases(session.user.id).catch(() => undefined)
      .then(() => refetchEntitlement())
      .catch(() => undefined);
  }, [session?.user?.id]);

  useEffect(() => {
    if (!isNative) return;
    let cancelled = false;
    setLoadingPrice(true);
    fetchPlusProduct().then((product) => {
      if (cancelled) return;
      setDisplayPrice(product?.displayPrice ?? '');
      setLoadingPrice(false);
    });
    return () => { cancelled = true; };
  }, [isNative, priceAttempt]);

  const isSubscribed = entitlement?.isPlus === true;

  async function handlePurchase() {
    if (!session?.user?.id) { setPurchaseError('Sign in to subscribe to Spellful Plus.'); return; }
    if (busy.current || !displayPrice || !canExplorePlus || isSubscribed) return;
    busy.current = true;
    setPurchasing(true);
    setPurchaseError(null);
    try {
      const result = await purchasePlus(session.user.id);
      if (result.ok && result.isPlus) {
        refetchEntitlement();
      } else if (result.error === 'ACCOUNT_MISMATCH') {
        setPurchaseError('Sign in to the Spellful account you used for this purchase.');
      } else if (result.error === 'PAYMENT_PENDING') {
        setPurchaseError('Google Play is processing your payment. Plus will unlock after confirmation.');
      } else if (result.error !== 'USER_CANCELLED') {
        setPurchaseError(`We could not confirm Plus access. If ${storeName} charged you, use Restore Purchases.`);
      }
    } finally {
      busy.current = false;
      setPurchasing(false);
    }
  }

  async function handleRestore() {
    if (!session?.user?.id) { setPurchaseError('Sign in to restore your purchases.'); return; }
    if (busy.current) return;
    busy.current = true;
    setRestoring(true);
    setPurchaseError(null);
    try {
      const result = await restorePurchases();
      if (result.ok && result.isPlus) {
        refetchEntitlement();
      } else if (result.error === 'ACCOUNT_MISMATCH') {
        setPurchaseError('Sign in to the Spellful account you used for this purchase.');
      } else if (result.error === 'NO_TRANSACTIONS' || result.ok) {
        setPurchaseError('No active Spellful Plus subscription was found.');
      } else if (result.error !== 'USER_CANCELLED') {
        setPurchaseError(`Could not restore purchases. Check your ${storeName} account and try again.`);
      }
    } finally {
      busy.current = false;
      setRestoring(false);
    }
  }

  const purchaseControls = (
    <PurchaseCta
      signedIn={!!session?.user?.id}
      checking={membershipLoading}
      canExplore={canExplorePlus}
      loadingPrice={loadingPrice}
      onRetry={() => { refetchEntitlement(); setPriceAttempt(value => value + 1); }}
      isSubscribed={isSubscribed}
      playMembership={playMembership}
      storeName={storeName}
      isNative={isNative}
      purchasing={purchasing}
      restoring={restoring}
      purchaseError={purchaseError}
      displayPrice={displayPrice}
      onPurchase={handlePurchase}
      onRestore={handleRestore}
    />
  );

  const activeTab = FEATURE_TABS.find((t) => t.id === activeFeature) ?? FEATURE_TABS[0];

  if (!plus) return null;

  return (
    <>
      <Helmet>
        <title>{meta.title}</title>
        <meta name="description" content={meta.description} />
        <meta property="og:title" content={meta.title} />
        <meta property="og:description" content={meta.description} />
        <meta property="og:type" content="website" />
      </Helmet>

      <main className="min-h-screen" style={{ background: 'hsl(var(--background))' }}>

        {/* ── Section 1: Premium Hero ── */}
        <section className="relative py-24 px-4 text-center overflow-hidden">
          {/* Radial cosmic glow */}
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
            style={{ background: 'radial-gradient(ellipse 80% 60% at 50% 0%, hsl(var(--cosmic-bg-center) / 0.55) 0%, transparent 70%)' }} />
          {/* Subtle star field */}
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
            style={{ backgroundImage: 'radial-gradient(1px 1px at 20% 30%, hsl(var(--primary) / 0.4) 0%, transparent 100%), radial-gradient(1px 1px at 80% 20%, hsl(var(--accent) / 0.3) 0%, transparent 100%), radial-gradient(1px 1px at 60% 70%, hsl(var(--primary) / 0.25) 0%, transparent 100%)' }} />

          <motion.div
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' as const }}
            className="relative max-w-2xl mx-auto"
          >
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full mb-6"
              style={{ background: 'hsl(var(--primary) / 0.1)', border: '1px solid hsl(var(--primary) / 0.3)' }}>
              <SupporterBadgeIcon size={14} />
              <span className="text-xs font-medium tracking-wide" style={{ color: 'hsl(var(--primary))' }}>
                {pricing.name}
              </span>
            </div>

            <h1 className="text-4xl md:text-6xl font-bold mb-5 leading-tight"
              style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
              Make Your Magic<br />
              <span style={{ color: 'hsl(var(--primary))' }}>Your Own.</span>
            </h1>

            <p className="text-base md:text-lg text-muted-foreground mb-10 max-w-xl mx-auto leading-relaxed">
              Upload a profile photo, choose a Spellful banner and accent color, and decide whether to show a supporter badge.
            </p>

            {purchaseControls}
          </motion.div>
        </section>

        {/* ── Section 2: Discover Your Plus Features ── */}
        <section className="py-20 px-4 max-w-3xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5, ease: 'easeOut' as const }}
            className="text-center mb-10"
          >
            <h2 className="text-2xl md:text-3xl font-bold mb-3"
              style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
              Discover Your Plus Features
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              More self-expression. Never less freedom.
            </p>
          </motion.div>

          {/* Feature tab selector */}
          <div className="flex flex-wrap justify-center gap-2 mb-8" role="tablist" aria-label="Plus features">
            {FEATURE_TABS.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeFeature === tab.id}
                aria-controls={`feature-panel-${tab.id}`}
                onClick={() => setActiveFeature(tab.id)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all"
                style={{
                  background: activeFeature === tab.id ? 'hsl(var(--primary))' : 'hsl(var(--card))',
                  color: activeFeature === tab.id ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))',
                  border: `1px solid ${activeFeature === tab.id ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`,
                }}
              >
                <span aria-hidden="true">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>

          {/* Feature panel */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeFeature}
              id={`feature-panel-${activeFeature}`}
              role="tabpanel"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease: 'easeOut' as const }}
              className="rounded-2xl p-8 text-center"
              style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--primary) / 0.2)' }}
            >
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5 text-2xl"
                style={{ background: 'hsl(var(--primary) / 0.12)', border: '1px solid hsl(var(--primary) / 0.2)' }}>
                {activeTab.icon}
              </div>
              <h3 className="text-xl font-bold mb-3"
                style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
                {activeTab.headline}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4 max-w-md mx-auto">
                {activeTab.body}
              </p>
              <p className="text-xs leading-relaxed max-w-sm mx-auto"
                style={{ color: 'hsl(var(--accent))' }}>
                {activeTab.detail}
              </p>
            </motion.div>
          </AnimatePresence>
        </section>

        {/* ── Section 2b: Profile Studio Preview ── */}
        <section className="py-12 px-4 max-w-sm mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5, ease: 'easeOut' as const }}
            className="text-center mb-8"
          >
            <h2 className="text-2xl md:text-3xl font-bold mb-3"
              style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
              Your Profile, Your Way
            </h2>
            <p className="text-sm text-muted-foreground max-w-xs mx-auto">
              Your own profile photo, curated Spellful banners and accent colors. Make your profile feel like you.
            </p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1, ease: 'easeOut' as const }}
          >
            <ProfileStudioPreview isSubscribed={isSubscribed} isSignedIn={!!session?.user?.id} membershipLoading={membershipLoading} canExplorePlus={canExplorePlus} />
          </motion.div>
        </section>

        {/* ── Section 3: Free vs Plus ── */}
        <section className="py-20 px-4 max-w-2xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5, ease: 'easeOut' as const }}
            className="text-center mb-10"
          >
            <h2 className="text-2xl md:text-3xl font-bold mb-3"
              style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
              Free vs Plus
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              The knowledge, community, and core tools stay free for everyone — always.
            </p>
          </motion.div>

          <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid hsl(var(--border))' }}>
            {/* Header row */}
            <div className="grid grid-cols-2">
              <div className="px-5 py-4 border-r" style={{ borderColor: 'hsl(var(--border))', background: 'hsl(var(--card))' }}>
                <p className="text-sm font-semibold text-foreground">{plus.comparison.freeLabel}</p>
                <p className="text-xs text-muted-foreground mt-0.5">Always free</p>
              </div>
              <div className="px-5 py-4" style={{ background: 'hsl(var(--primary) / 0.08)' }}>
                <p className="text-sm font-semibold" style={{ color: 'hsl(var(--primary))' }}>
                  {plus.comparison.plusLabel}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">{displayPrice ? displayPrice + '/month' : 'Store price unavailable'}</p>
              </div>
            </div>

            {/* Items */}
            <div className="grid grid-cols-2 border-t" style={{ borderColor: 'hsl(var(--border))' }}>
              <div className="px-5 py-5 border-r space-y-2.5"
                style={{ borderColor: 'hsl(var(--border))', background: 'hsl(var(--card))' }}>
                <ContentListContext field="plus.comparison.freeItems">
                  {plus.comparison.freeItems.map((item, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 mt-0.5 flex-shrink-0"
                        style={{ color: 'hsl(var(--success))' }} />
                      <span className="text-xs text-foreground leading-snug">{item}</span>
                    </div>
                  ))}
                </ContentListContext>
              </div>
              <div className="px-5 py-5 space-y-2.5"
                style={{ background: 'hsl(var(--primary) / 0.04)' }}>
                <ContentListContext field="plus.comparison.plusItems">
                  {plus.comparison.plusItems.map((item, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <span className="mt-0.5 flex-shrink-0 text-xs" style={{ color: 'hsl(var(--primary))' }}>✦</span>
                      <span className="text-xs text-foreground leading-snug">{item}</span>
                    </div>
                  ))}
                </ContentListContext>
              </div>
            </div>
          </div>

          {/* Why free note */}
          <motion.div
            initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
            viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }}
            className="mt-6 px-6 py-5 rounded-2xl text-center"
            style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
          >
            <p className="text-xs font-semibold mb-2" style={{ color: 'hsl(var(--primary))' }}>
              {whyFree.heading}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">{whyFree.body}</p>
          </motion.div>
        </section>

        {/* ── Section 4: Pricing ── */}
        <section id="plus-membership" className="scroll-mt-24 py-20 px-4 max-w-sm mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5, ease: 'easeOut' as const }}
          >
            <h2 className="text-2xl md:text-3xl font-bold mb-8"
              style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
              Simple Membership
            </h2>

            <div className="rounded-3xl p-8"
              style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--primary) / 0.3)' }}>
              {/* Price */}
              <div className="mb-6">
                <div className="flex items-baseline justify-center gap-1 mb-1">
                  <span className="text-4xl font-bold" style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--primary))' }}>
                    {displayPrice}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">Spellful Plus · Monthly subscription</p>
              </div>

              <CelestialDivider />

              {/* Included list */}
              <ul className="space-y-2.5 text-left my-6">
                {FEATURE_TABS.map((f) => (
                  <li key={f.id} className="flex items-center gap-2.5">
                    <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ background: 'hsl(var(--primary) / 0.15)' }}>
                      <Check className="w-3 h-3" style={{ color: 'hsl(var(--primary))' }} />
                    </div>
                    <span className="text-sm text-foreground">{f.label}</span>
                  </li>
                ))}
              </ul>

              <CelestialDivider />

              <div className="mt-6">
                {purchaseControls}
              </div>
            </div>
          </motion.div>
        </section>

        {/* ── Section 5: FAQ ── */}
        <section className="py-20 px-4 max-w-2xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.5, ease: 'easeOut' as const }}
            className="text-center mb-10"
          >
            <h2 className="text-2xl md:text-3xl font-bold"
              style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
              Questions
            </h2>
          </motion.div>

          <div className="rounded-2xl overflow-hidden"
            style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}>
            <ContentListContext field="plus.faq">
              {faqItems.map((item) => (
                <div key={item.id} className="border-b last:border-0"
                  style={{ borderColor: 'hsl(var(--border))' }}>
                  <button
                    onClick={() => setOpenFaqId((prev) => (prev === item.id ? null : item.id))}
                    className="w-full flex items-center justify-between px-6 py-4 text-left gap-4 transition-colors hover:bg-black/5"
                    aria-expanded={openFaqId === item.id}
                  >
                    <span className="text-sm font-medium text-foreground">{item.question}</span>
                    <span className="flex-shrink-0 text-muted-foreground">
                      {openFaqId === item.id
                        ? <ChevronUp className="w-4 h-4" />
                        : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {openFaqId === item.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: 'easeInOut' as const }}
                        style={{ overflow: 'hidden' }}
                      >
                        <p className="px-6 pb-5 text-sm text-muted-foreground leading-relaxed">
                          {item.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </ContentListContext>
          </div>
        </section>

        {/* ── Section 6: Closing invitation ── */}
        <section className="py-20 px-4 text-center relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
            style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 100%, hsl(var(--cosmic-bg-center) / 0.4) 0%, transparent 70%)' }} />
          <motion.div
            initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }} transition={{ duration: 0.6, ease: 'easeOut' as const }}
            className="relative max-w-xl mx-auto"
          >
            <div className="text-3xl mb-4" aria-hidden="true">✦</div>
            <h2 className="text-2xl md:text-4xl font-bold mb-4"
              style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))' }}>
              Personalize your sanctuary.
            </h2>
            <p className="text-sm md:text-base text-muted-foreground mb-8 leading-relaxed max-w-md mx-auto">
              Upload a profile photo, choose a banner and accent color, and show an optional supporter badge.
            </p>
            {purchaseControls}
          </motion.div>
        </section>

        {/* ── Footer links ── */}
        <div className="py-8 px-4 text-center border-t" style={{ borderColor: 'hsl(var(--border))' }}>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
            <Link to="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</Link>
            <span aria-hidden="true">·</span>
            <Link to="/terms" className="hover:text-foreground transition-colors">Terms of Use</Link>
            <span aria-hidden="true">·</span>
            <a href={playMembership || platform === 'android' ? playSubscriptionsUrl : subscriptionsUrl} target="_blank" rel="noopener noreferrer"
              className="hover:text-foreground transition-colors">Manage Subscription with {playMembership ? 'Google Play' : storeName}</a>
            {isNative && session?.user?.id && (
              <>
                <span aria-hidden="true">·</span>
                <button onClick={handleRestore} disabled={restoring || purchasing || membershipLoading}
                  className="hover:text-foreground transition-colors disabled:opacity-50">
                  {restoring ? 'Restoring…' : 'Restore Purchases'}
                </button>
              </>
            )}
          </div>
          {purchaseError && <p role="status" className="mt-3 text-sm text-destructive">{purchaseError}</p>}
        </div>

      </main>
    </>
  );
}
