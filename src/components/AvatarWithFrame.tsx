import { ARTWORK_AVATAR_APERTURE, ARTWORK_FRAME_DEFS, artworkFrameSrc, type ArtworkFrameKey } from '@/lib/avatar-frames';
import { profileAvatar } from '@/lib/default-avatars';
import { uploadedMediaUrl } from '@/lib/native-api';
import { useEffect, useState } from 'react';
import { subscribeAvatarChanged, type AvatarChange } from '@/lib/profile-avatar-sync';
/**
 * AvatarWithFrame — shared component used by Profile Studio AND the live
 * /u/[username] public profile. Renders a circular avatar with an optional
 * color frame or a transparent illustrated overlay. All frames are free.
 * Existing color rings use CSS variables in src/styles/globals.css.
 *
 * Props:
 *   src          — uploaded avatar URL (takes priority over preset)
 *   avatarPreset — key for a default witch-hat avatar slot
 *   frameKey     — one of the FRAME_DEFS keys, or '' for none
 *   size         — diameter in px (default 96)
 *   alt          — alt text for the avatar image
 *   className    — extra classes on the outer wrapper
 */

// ─── Frame catalogue ──────────────────────────────────────────────────────────
// Keep saved color-frame keys and add the eight illustrated frames.
// Keys are stored in user.avatarFrame in the DB.

export type FrameKey =
  | ArtworkFrameKey
  | ''
  | 'obsidian'
  | 'amethyst'
  | 'lunar'
  | 'emerald'
  | 'sapphire'
  | 'crimson'
  | 'golden'
  | 'rose-quartz'
  | 'smoky'
  | 'aurora'
  | 'violet'
  | 'ivory'
  | 'copper'
  | 'jade'
  | 'astral';

export type FrameDef = {
  key: FrameKey;
  label: string;
  artworkSrc?: never;
  /** CSS variable name for the primary ring color (without --) */
  cssVar: string;
  /** CSS variable name for the inner highlight color (without --) */
  highlightVar: string;
} | {
  key: ArtworkFrameKey;
  label: string;
  artworkSrc: string;
};

export const FRAME_DEFS: FrameDef[] = [
  ...ARTWORK_FRAME_DEFS.map(frame => ({ ...frame, artworkSrc: artworkFrameSrc(frame.key) })),
  { key: 'obsidian',    label: 'Midnight Obsidian',  cssVar: 'frame-obsidian',    highlightVar: 'frame-obsidian-hi'    },
  { key: 'amethyst',    label: 'Amethyst Veil',      cssVar: 'frame-amethyst',    highlightVar: 'frame-amethyst-hi'    },
  { key: 'lunar',       label: 'Lunar Mist',         cssVar: 'frame-lunar',       highlightVar: 'frame-lunar-hi'       },
  { key: 'emerald',     label: 'Emerald Oracle',     cssVar: 'frame-emerald',     highlightVar: 'frame-emerald-hi'     },
  { key: 'sapphire',    label: 'Celestial Sapphire', cssVar: 'frame-sapphire',    highlightVar: 'frame-sapphire-hi'    },
  { key: 'crimson',     label: 'Crimson Ritual',     cssVar: 'frame-crimson',     highlightVar: 'frame-crimson-hi'     },
  { key: 'golden',      label: 'Golden Alchemy',     cssVar: 'frame-golden',      highlightVar: 'frame-golden-hi'      },
  { key: 'rose-quartz', label: 'Rose Quartz',        cssVar: 'frame-rose-quartz', highlightVar: 'frame-rose-quartz-hi' },
  { key: 'smoky',       label: 'Smoky Moonstone',    cssVar: 'frame-smoky',       highlightVar: 'frame-smoky-hi'       },
  { key: 'aurora',      label: 'Aurora Spirit',      cssVar: 'frame-aurora',      highlightVar: 'frame-aurora-hi'      },
  { key: 'violet',      label: 'Violet Eclipse',     cssVar: 'frame-violet',      highlightVar: 'frame-violet-hi'      },
  { key: 'ivory',       label: 'Ivory Sanctuary',    cssVar: 'frame-ivory',       highlightVar: 'frame-ivory-hi'       },
  { key: 'copper',      label: 'Copper Enchantment', cssVar: 'frame-copper',      highlightVar: 'frame-copper-hi'      },
  { key: 'jade',        label: 'Mystic Jade',        cssVar: 'frame-jade',        highlightVar: 'frame-jade-hi'        },
  { key: 'astral',      label: 'Astral Twilight',    cssVar: 'frame-astral',      highlightVar: 'frame-astral-hi'      },
];


// ─── Props ────────────────────────────────────────────────────────────────────
export interface AvatarWithFrameProps {
  /** Enables immediate refresh when this member saves their appearance. */
  userId?: string;
  src?: string | null;
  avatarPreset?: string;
  frameKey?: string;
  size?: number;
  /** Fit the whole image and frame inside an existing responsive avatar slot. */
  fitContainer?: boolean;
  /** @deprecated No longer used — frames are available to all users */
  isPlus?: boolean;
  /** @deprecated No longer used — no Plus lock on frames */
  showLock?: boolean;
  alt?: string;
  className?: string;
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function AvatarWithFrame({
  userId,
  src,
  avatarPreset,
  frameKey = '',
  size = 96,
  fitContainer = false,
  // isPlus and showLock accepted but ignored — frames are free for all
  alt = 'Avatar',
  className = '',
}: AvatarWithFrameProps) {
  const [failedArtwork, setFailedArtwork] = useState<string | null>(null);
  const [savedAppearance, setSavedAppearance] = useState<AvatarChange | null>(null);
  // A fresh server response takes precedence over an earlier local save.
  useEffect(() => { setSavedAppearance(null); }, [userId, src, avatarPreset, frameKey]);
  useEffect(() => {
    if (!userId) return;
    return subscribeAvatarChanged(change => {
      if (change.userId === userId) setSavedAppearance(current => ({ ...current, ...change }));
    });
  }, [userId]);
  const appearance = savedAppearance?.userId === userId ? savedAppearance : null;
  const currentSrc = appearance?.image !== undefined ? appearance.image : src;
  const currentPreset = appearance?.avatarPreset !== undefined ? appearance.avatarPreset ?? undefined : avatarPreset;
  const currentFrame = appearance?.avatarFrame !== undefined ? appearance.avatarFrame ?? '' : frameKey;
  // Resolve avatar image source
  const avatarSrc = profileAvatar(currentSrc, currentPreset);

  // Resolve frame def
  const frameDef = FRAME_DEFS.find(f => f.key === currentFrame) ?? null;
  const artwork = frameDef && 'artworkSrc' in frameDef ? frameDef.artworkSrc : undefined;
  const showArtwork = artwork && failedArtwork !== artwork;
  const colorFrame = frameDef && 'cssVar' in frameDef ? frameDef : null;

  // Ring thickness and gap scale with avatar size
  const ringThickness = fitContainer ? 2 : Math.max(3, Math.round(size * 0.055));
  const gap = fitContainer ? 1 : Math.max(2, Math.round(size * 0.03));
  const outerSize = size + (ringThickness + gap) * 2;
  const glowPx = Math.round(size * 0.12);
  const imageSize = showArtwork ? ARTWORK_AVATAR_APERTURE
    : fitContainer ? `calc(100% - ${colorFrame ? (ringThickness + gap) * 2 : 0}px)` : size;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: fitContainer ? '100%' : outerSize, height: fitContainer ? '100%' : outerSize }}
    >
      {/* Frame ring — CSS border + box-shadow for depth */}
      {colorFrame && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: `${ringThickness}px solid hsl(var(--${colorFrame.cssVar}))`,
            boxShadow: [
              `inset 0 0 0 1px hsl(var(--${colorFrame.highlightVar}) / 0.38)`,
              `0 0 0 1px hsl(var(--${colorFrame.highlightVar}) / 0.18)`,
              `0 2px ${glowPx}px hsl(var(--${colorFrame.cssVar}) / 0.5)`,
            ].join(', '),
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Avatar circle */}
      <div
        style={{
          width: imageSize,
          height: imageSize,
          borderRadius: '50%',
          overflow: 'hidden',
          background: 'hsl(var(--muted))',
          flexShrink: 0,
          position: 'relative',
        }}
      >
        <img
          src={uploadedMediaUrl(avatarSrc)}
          onError={event => {
            const fallback = profileAvatar(null, currentPreset);
            if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
          }}
          alt={alt}
          width={size}
          height={size}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </div>

      {/* Shared artwork overlays are decorative, centered and click-through. */}
      {showArtwork && (
        <img
          src={artwork}
          onError={() => setFailedArtwork(artwork)}
          aria-hidden="true"
          alt=""
          draggable={false}
          decoding="async"
          loading="lazy"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
        />
      )}
    </div>
  );
}
