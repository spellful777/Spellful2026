import { saveMemberSettings } from '@/server/lib/dm-settings.js';
import { accountMessageOptions } from '@/server/lib/dm-permissions.js';
import { findDefaultAvatar } from '@/lib/default-avatars';
import { getEntitlement } from '@/server/lib/plus-entitlement.js';
import { parseProfileFeature } from '@/lib/profile-feature';
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { user, communityPosts, profilePlaylists } from '@/server/db/schema.js';
import { and, eq } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';
import { blockedName } from '@/server/lib/community-filter.js';
import { validateUsernameFormat, normalizeUsername, usernameErrorMessage } from '@/server/lib/username-rules.js';

import { ARTWORK_FRAME_DEFS } from '@/lib/avatar-frames';
import { COVER_PRESETS } from '@/lib/profile-look';

const VALID_ACCENTS = ['', 'gold', 'lavender', 'rose', 'sage', 'sky', 'ember', 'violet', 'moon'];
const VALID_THEMES = ['', 'celestial', 'forest', 'lunar', 'gothic', 'cottage', 'crystal'];
const VALID_LAYOUTS = ['compact', 'classic', 'immersive'];
const VALID_FRAMES = [
  ...ARTWORK_FRAME_DEFS.map(frame => frame.key),
  '', 'obsidian', 'amethyst', 'lunar', 'emerald', 'sapphire',
  'crimson', 'golden', 'rose-quartz', 'smoky', 'aurora',
  'violet', 'ivory', 'copper', 'jade', 'astral',
  // legacy keys — accepted but stored as-is for graceful migration
  'moon', 'celestial', 'botanical', 'crystal', 'ornate',
  'frame-1', 'frame-2', 'frame-3', 'frame-4', 'frame-5',
  'frame-6', 'frame-7', 'frame-8', 'frame-9', 'frame-10',
];

// Canonical base URLs for platforms that accept @username handles.
// The handle is appended directly after the base (base already ends with / or @).
const PLATFORM_BASE: Record<string, string> = {
  instagram: 'https://instagram.com/',
  tiktok:    'https://tiktok.com/@',
  threads:   'https://threads.net/@',
  youtube:   'https://youtube.com/',
  spotify:   'https://open.spotify.com/user/',
};

export default async function handler(req: Request, res: Response) {
  try {
    if (!db) return res.status(503).json({ error: 'Database unavailable' });
    const session = await getAuthSession(req);
    if (!session?.user?.id) return res.status(401).json({ error: 'Unauthorized' });

    const body = req.body as {
      name?: string;
      username?: string;
      bio?: string;
      location?: string;
      witchPath?: string;
      profileVisibility?: string;
      messagePermission?: string;
      invitePermission?: string;
      notificationPreferences?: Record<string, boolean>;
      sunSign?: string;
      moonSign?: string;
      risingSign?: string;
      coverImage?: string | null;
      coverPreset?: string;
      accentColor?: string;
      pronouns?: string;
      interestTags?: string[];
      socialLinks?: Record<string, string>;
      // Profile 3.0
      avatarPreset?: string;
      profileTheme?: string;
      avatarFrame?: string;
      practiceLabels?: string[];
      profileStatus?: string;
      featuredAbout?: unknown;
      profileSections?: { id: string; enabled: boolean; order: number }[];
      hideOnlineStatus?: boolean;
      // Profile 4.0
      profileLayout?: string;
      // Profile 5.0 -- field-level visibility
      bioVisibility?: string;
      locationVisibility?: string;
      zodiacVisibility?: string;
      socialLinksVisibility?: string;
    };

    if (body.profileVisibility !== undefined && body.profileVisibility !== 'private') {
      const [account] = await db.select({ isInternalQa: user.isInternalQa }).from(user).where(eq(user.id, session.user.id)).limit(1);
      if (account?.isInternalQa) return res.status(403).json({ error: 'Internal QA accounts must remain private' });
    }

    const featuredAbout = parseProfileFeature(body.featuredAbout);
    if (body.featuredAbout !== undefined && body.featuredAbout !== null && !featuredAbout)
      return res.status(400).json({ error: 'Choose a valid featured item.' });

    const {
      name, username, bio, location, witchPath, profileVisibility,
      messagePermission, invitePermission, notificationPreferences,
      sunSign, moonSign, risingSign,
      coverImage, coverPreset, accentColor, pronouns,
      interestTags, socialLinks,
      avatarPreset, profileTheme, avatarFrame, practiceLabels, profileStatus, profileSections,
      hideOnlineStatus, profileLayout,
      bioVisibility, locationVisibility, zodiacVisibility, socialLinksVisibility,
    } = body;

    if (featuredAbout && featuredAbout.kind !== 'link') {
      const owner = session.user.id;
      const [item] = featuredAbout.kind === 'playlist'
        ? await db.select({ id: profilePlaylists.id }).from(profilePlaylists)
          .where(and(eq(profilePlaylists.id, featuredAbout.id), eq(profilePlaylists.userId, owner))).limit(1)
        : await db.select({ id: communityPosts.id }).from(communityPosts)
          .where(and(eq(communityPosts.id, featuredAbout.id), eq(communityPosts.userId, owner),
            eq(communityPosts.type, 'spark'), eq(communityPosts.isHidden, false))).limit(1);
      if (!item) return res.status(400).json({ error: 'Choose one of your available items.' });
    }
    if (coverPreset !== undefined && coverPreset !== '' && !COVER_PRESETS.some(p => p.key === coverPreset))
      return res.status(400).json({ error: 'Choose a Spellful banner preset.' });
    if (coverImage || coverPreset || accentColor || avatarFrame) {
      const [saved] = await db.select({ coverImage: user.coverImage, coverPreset: user.coverPreset, accentColor: user.accentColor, avatarFrame: user.avatarFrame }).from(user)
        .where(eq(user.id, session.user.id)).limit(1);
      if (coverImage && coverImage !== saved?.coverImage)
        return res.status(400).json({ error: 'Custom banner uploads are not available.' });
      if (avatarFrame && /^frame-\d+$/.test(avatarFrame) && avatarFrame !== saved?.avatarFrame)
        return res.status(400).json({ error: 'This legacy frame is not available.' });
      const premium = (coverPreset && coverPreset !== 'spellful-default' && coverPreset !== saved?.coverPreset) ||
        (accentColor && accentColor !== 'gold' && accentColor !== saved?.accentColor);
      if (premium && !(await getEntitlement(session.user.id)).isPlus)
        return res.status(403).json({ error: 'Spellful Plus is required for this banner or accent.' });
    }

    const VALID_MSG_PERMS = accountMessageOptions;
    const VALID_INVITE_PERMS = ['everyone', 'nobody'];
    if (messagePermission && !VALID_MSG_PERMS.includes(messagePermission))
      return res.status(400).json({ error: 'Invalid messagePermission' });
    if (invitePermission && !VALID_INVITE_PERMS.includes(invitePermission))
      return res.status(400).json({ error: 'Invalid invitePermission' });

    // Validate username format + uniqueness if changing
    if (username !== undefined) {
      const fmtErr = validateUsernameFormat(username);
      if (fmtErr) return res.status(400).json({ error: usernameErrorMessage(fmtErr), code: fmtErr });
      const normalized = normalizeUsername(username);
      const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.usernameNormalized, normalized)).limit(1);
      if (existing && existing.id !== session.user.id)
        return res.status(409).json({ error: usernameErrorMessage('taken'), code: 'taken' });
      // The profile form resends the current name, so only a new one is checked.
      if (!existing && blockedName(username)) return res.status(400).json({ error: 'Choose a different username.', code: 'not_allowed' });
    }

    if (profileTheme !== undefined && !VALID_THEMES.includes(profileTheme))
      return res.status(400).json({ error: 'Invalid profile theme' });
    if (avatarFrame !== undefined && !VALID_FRAMES.includes(avatarFrame))
      return res.status(400).json({ error: 'Invalid avatar frame' });
    const hat = findDefaultAvatar(avatarPreset);
    if (avatarPreset !== undefined && avatarPreset !== '' && !hat)
      return res.status(400).json({ error: 'Invalid avatar preset' });
    if (profileStatus !== undefined && profileStatus.length > 100)
      return res.status(400).json({ error: 'Status must be 100 characters or fewer' });
    if (profileLayout !== undefined && !VALID_LAYOUTS.includes(profileLayout))
      return res.status(400).json({ error: 'Invalid profile layout' });
    const VALID_VIS = ['public', 'coven', 'private'];
    if (bioVisibility !== undefined && !VALID_VIS.includes(bioVisibility))
      return res.status(400).json({ error: 'Invalid bioVisibility' });
    if (locationVisibility !== undefined && !VALID_VIS.includes(locationVisibility))
      return res.status(400).json({ error: 'Invalid locationVisibility' });
    if (zodiacVisibility !== undefined && !VALID_VIS.includes(zodiacVisibility))
      return res.status(400).json({ error: 'Invalid zodiacVisibility' });
    if (socialLinksVisibility !== undefined && !VALID_VIS.includes(socialLinksVisibility))
      return res.status(400).json({ error: 'Invalid socialLinksVisibility' });

    if (bio && bio.length > 160) return res.status(400).json({ error: 'Bio must be 160 characters or less' });
    if (pronouns && pronouns.length > 60) return res.status(400).json({ error: 'Pronouns must be 60 characters or less' });

    if (accentColor !== undefined && !VALID_ACCENTS.includes(accentColor))
      return res.status(400).json({ error: 'Invalid accent color' });

    // Sanitize and normalize social links.
    // Accepts: empty string, full https:// URLs, @username handles, and bare hostnames.
    // @username handles are normalized to canonical profile URLs per platform so the
    // public profile can render them as working links.
    const cleanSocial: Record<string, string> = {};
    if (socialLinks && typeof socialLinks === 'object') {
      for (const [k, v] of Object.entries(socialLinks)) {
        if (typeof v !== 'string') continue;
        const trimmed = v.trim();
        if (trimmed === '') { cleanSocial[k] = ''; continue; }
        // Already a full URL -- keep as-is
        if (/^https?:\/\//i.test(trimmed)) {
          cleanSocial[k] = trimmed.slice(0, 300);
          continue;
        }
        // @username handle -- normalize to platform URL if we know the base
        if (trimmed.startsWith('@')) {
          const handle = trimmed.slice(1); // strip leading @
          const base = PLATFORM_BASE[k];
          if (base) {
            cleanSocial[k] = (base + handle).slice(0, 300);
          }
          // unknown platform with @handle -- skip (cannot form a valid URL)
          continue;
        }
        // Bare hostname (e.g. "yourblog.tumblr.com") -- prepend https://
        if (/^[a-zA-Z0-9]/.test(trimmed) && trimmed.includes('.')) {
          cleanSocial[k] = ('https://' + trimmed).slice(0, 300);
          continue;
        }
        // Anything else -- discard
      }
    }

    await saveMemberSettings(session.user.id, {
      ...(name !== undefined ? { name: name.slice(0, 80) } : {}),
      ...(username !== undefined ? { username, usernameNormalized: normalizeUsername(username) } : {}),
      ...(bio !== undefined ? { bio } : {}),
      ...(location !== undefined ? { location } : {}),
      ...(witchPath !== undefined ? { witchPath } : {}),
      ...(profileVisibility ? { profileVisibility } : {}),
      ...(messagePermission ? { messagePermission } : {}),
      ...(invitePermission ? { invitePermission } : {}),
      ...(notificationPreferences !== undefined ? { notificationPreferences } : {}),
      ...(sunSign !== undefined ? { sunSign } : {}),
      ...(moonSign !== undefined ? { moonSign } : {}),
      ...(risingSign !== undefined ? { risingSign } : {}),
      ...(coverImage !== undefined ? { coverImage } : {}),
      ...(coverPreset !== undefined ? { coverPreset } : {}),
      ...(accentColor !== undefined ? { accentColor } : {}),
      ...(pronouns !== undefined ? { pronouns } : {}),
      ...(interestTags !== undefined ? { interestTags } : {}),
      ...(socialLinks !== undefined ? { socialLinks: cleanSocial } : {}),
      ...(profileTheme !== undefined ? { profileTheme } : {}),
      ...(hat ? { avatarPreset: hat.key, image: hat.src } : avatarPreset === '' ? { avatarPreset: '' } : {}),
      ...(avatarFrame !== undefined ? { avatarFrame } : {}),
      ...(practiceLabels !== undefined ? { practiceLabels } : {}),
      ...(profileStatus !== undefined ? { profileStatus } : {}),
      ...(body.featuredAbout !== undefined ? { featuredAbout } : {}),
      ...(profileSections !== undefined ? { profileSections } : {}),
      ...(hideOnlineStatus !== undefined ? { hideOnlineStatus } : {}),
      ...(profileLayout !== undefined ? { profileLayout } : {}),
      ...(bioVisibility !== undefined ? { bioVisibility } : {}),
      ...(locationVisibility !== undefined ? { locationVisibility } : {}),
      ...(zodiacVisibility !== undefined ? { zodiacVisibility } : {}),
      ...(socialLinksVisibility !== undefined ? { socialLinksVisibility } : {}),
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('[profile/PATCH] DB error:', err);
    console.error(JSON.stringify({ event: 'profile.patch.error', msg: String(err).slice(0, 120) }));
    res.status(500).json({ error: 'Failed to update profile' });
  }
}
