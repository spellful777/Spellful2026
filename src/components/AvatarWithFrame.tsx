import { profileAvatar } from '@/lib/default-avatars';
import { uploadedMediaUrl } from '@/lib/native-api';
import { useEffect, useState } from 'react';
import { subscribeAvatarChanged, type AvatarChange } from '@/lib/profile-avatar-sync';
/**
 * AvatarWithFrame — shared component used by Profile Studio AND the live
 * /u/[username] public profile. Renders a circular avatar with an optional
 * CSS-generated color frame ring.
 *
 * Frames are pure CSS — no images, no Plus gating. Each frame is a named
 * color option rendered as a layered border/shadow ring around the avatar.
 * Colors are defined as CSS variables in src/styles/globals.css.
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
// 15 color options, all rendered with CSS variables. No images, no Plus gating.
// Keys are stored in user.avatarFrame in the DB.

export type FrameKey =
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
  /** CSS variable name for the primary ring color (without --) */
  cssVar: string;
  /** CSS variable name for the inner highlight color (without --) */
  highlightVar: string;
};

export const FRAME_DEFS: FrameDef[] = [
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

  // Ring thickness and gap scale with avatar size
  const ringThickness = fitContainer ? 2 : Math.max(3, Math.round(size * 0.055));
  const gap = fitContainer ? 1 : Math.max(2, Math.round(size * 0.03));
  const outerSize = size + (ringThickness + gap) * 2;
  const glowPx = Math.round(size * 0.12);
  const imageSize = fitContainer ? `calc(100% - ${frameDef ? (ringThickness + gap) * 2 : 0}px)` : size;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: fitContainer ? '100%' : outerSize, height: fitContainer ? '100%' : outerSize }}
    >
      {/* Frame ring — CSS border + box-shadow for depth */}
      {frameDef && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: `${ringThickness}px solid hsl(var(--${frameDef.cssVar}))`,
            boxShadow: [
              `inset 0 0 0 1px hsl(var(--${frameDef.highlightVar}) / 0.38)`,
              `0 0 0 1px hsl(var(--${frameDef.highlightVar}) / 0.18)`,
              `0 2px ${glowPx}px hsl(var(--${frameDef.cssVar}) / 0.5)`,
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
    </div>
  );
}
