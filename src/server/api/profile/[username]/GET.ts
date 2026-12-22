import { readDmSettings } from '@/server/lib/dm-settings.js';
import { accountPermission } from '@/server/lib/dm-permissions.js';
import { authorOfficial } from '@/server/lib/official-author.js';
import { memberAvatar } from '@/server/lib/member-avatar.js';
import { STARTER_AVATAR } from '@/lib/default-avatars';
import { canViewStarterProfile, profileLocator } from '@/server/lib/starter-profile.js';
import { postAudienceAllows, postForumAllows, sharedSourceAllows } from '@/server/lib/community-post-access.js';
import { profileActivity } from '@/server/lib/profile-activity.js';
import { profileAudience } from '@/server/lib/profile-audience.js';
import type { Request, Response } from 'express';
import { db } from '@/server/db/client.js';
import { user, covenConnections, communityBlocks, userFollows, communityPosts, profilePlaylists, profileSoundscapesSettings } from '@/server/db/schema.js';
import { eq, and, or, count, desc, isNotNull, sql } from 'drizzle-orm';
import { getAuthSession } from '@/server/lib/auth-session.js';

export default async function handler(req: Request<{ username: string }>, res: Response) {
  try {
    if (!db) return res.status(503).json({ error: 'Database unavailable' });
    res.setHeader('Cache-Control', 'private, no-store');
    const { username } = req.params;
    const session = await getAuthSession(req);
    const viewerId = session?.user?.id ?? null;

    // Prefer a real username; old member links may instead contain a raw account ID.
    // The explicit ~ prefix always means ID, and IDs are matched case-sensitively.
    const locator = profileLocator(username);
    const usernameMatch = locator.username !== null ? or(
      eq(user.usernameNormalized, locator.username),
      sql`(username_normalized IS NULL AND LOWER(username) = ${locator.username})`,
    ) : undefined;
    const idMatch = sql`BINARY ${user.id} = BINARY ${locator.memberId}`;
    const [profile] = await db
      .select({
        id: user.id,
        platformRole: user.platformRole,
        deletionRequestedAt: user.deletionRequestedAt,
        name: user.name,
        authorOfficial,
        username: user.username,
        image: memberAvatar,
        bio: user.bio,
        location: user.location,
        witchPath: user.witchPath,
        profileVisibility: user.profileVisibility,
        sunSign: user.sunSign,
        moonSign: user.moonSign,
        risingSign: user.risingSign,
        createdAt: user.createdAt,
        coverImage: user.coverImage,
        coverPreset: user.coverPreset,
        accentColor: user.accentColor,
        pronouns: user.pronouns,
        interestTags: user.interestTags,
        socialLinks: user.socialLinks,
        // Profile 3.0
        avatarPreset: user.avatarPreset,
        profileTheme: user.profileTheme,
        avatarFrame: user.avatarFrame,
        practiceLabels: user.practiceLabels,
        profileStatus: user.profileStatus,
        featuredAbout: user.featuredAbout,
        profileSections: user.profileSections,
        hideOnlineStatus: user.hideOnlineStatus,
        shareFollowing: user.shareFollowing,
        invitePermission: user.invitePermission,
        messagePermission: user.messagePermission,
        profileLayout: user.profileLayout,
        bioVisibility: user.bioVisibility,
        locationVisibility: user.locationVisibility,
        zodiacVisibility: user.zodiacVisibility,
        socialLinksVisibility: user.socialLinksVisibility,
      })
      .from(user)
      .where(usernameMatch ? or(usernameMatch, idMatch) : idMatch)
      .orderBy(usernameMatch ? sql`CASE WHEN ${usernameMatch} THEN 0 ELSE 1 END` : user.id)
      .limit(1);

    if (!profile || profile.deletionRequestedAt || profile.platformRole === 'banned')
      return res.status(404).json({ error: 'Profile not found' });

    const access = await profileAudience(profile, viewerId, req.query.preview);
    if (!access) return res.status(404).json({ error: 'Profile unavailable' });

    // Username selection is optional at registration. Render a basic identity
    // without changing the member's visibility or exposing private profile data.
    if (!profile.username?.trim()) {
      if (!canViewStarterProfile(viewerId, access))
        return res.status(viewerId ? 403 : 404).json({ error: viewerId ? 'This profile is private' : 'Profile unavailable' });
      if (req.query.activity || req.query.following === '1' || req.query.followers === '1')
        return res.status(403).json({ error: 'Profile not set up yet' });
      const basic = { id: profile.id, name: profile.name?.trim() || 'Spellful member', username: null, image: STARTER_AVATAR.src };
      if (req.query.summary === '1')
        return res.json({ ...basic, starterProfile: true, isOwn: access.owner, avatarPreset: null, avatarFrame: null, bio: null,
          covenCount: 0, followerCount: 0, followingCount: 0, inCoven: access.coven });
      return res.json({ starterProfile: true, profile: basic, isOwn: access.owner, connectionStatus: null,
        connectionId: null, covenCount: 0, followerCount: 0, followingCount: 0, isFollowing: false,
        canViewFollowing: false, canRequestCoven: false });
    }
    if (!access.allowed) return res.status(403).json({ error: profile.profileVisibility === 'coven' ? 'This profile is coven-only' : 'This profile is private' });
    async function socialCounts() {
      const [[covenRow], [followerRow], [followingRow]] = await Promise.all([
        db.select({ n: count() }).from(covenConnections).where(
          and(
            or(
              eq(covenConnections.requesterId, profile.id),
              eq(covenConnections.receiverId, profile.id)
            ),
            eq(covenConnections.status, 'accepted')
          )
        ),
        db.select({ n: count() }).from(userFollows).where(
          eq(userFollows.followingId, profile.id)
        ),
        db.select({ n: count() }).from(userFollows).where(eq(userFollows.followerId, profile.id)),
      ]);
      return { followingCount: Number(followingRow?.n ?? 0), covenCount: Number(covenRow?.n ?? 0), followerCount: Number(followerRow?.n ?? 0) };
    }
    if (req.query.summary === '1') {
      return res.json({
        name: profile.name, username: profile.username, image: profile.image, authorOfficial: profile.authorOfficial,
        avatarPreset: profile.avatarPreset, avatarFrame: profile.avatarFrame,
        bio: access.allows(profile.bioVisibility) ? profile.bio : null,
        ...await socialCounts(), inCoven: access.coven, isOwn: access.owner,
      });
    }
    const tab = req.query.activity;
    if (tab === 'sparks' || tab === 'replies' || tab === 'media') {
      const before = Number(req.query.before);
      return res.json(await profileActivity(profile.id, access, viewerId, tab, Number.isSafeInteger(before) && before > 0 ? before : 0, typeof req.query.before === 'string' ? req.query.before : undefined));
    }
    const isOwn = access.owner;
    const canViewFollowing = isOwn || !!profile.shareFollowing;
    if (req.query.following === '1' || req.query.followers === '1') {
      const followers = req.query.followers === '1';
      const listViewer = access.preview ? null : viewerId;
      if (!followers && !canViewFollowing) return res.status(403).json({ error: 'Following list is private' });

      const pageSize = 30;
      const before = Number(req.query.before);
      const entries = await db
        .select({ followId: userFollows.id, username: user.username, name: user.name, image: memberAvatar })
        .from(userFollows)
        .innerJoin(user, eq(user.id, followers ? userFollows.followerId : userFollows.followingId))
        .where(and(
          eq(followers ? userFollows.followingId : userFollows.followerId, profile.id),
          isNotNull(user.username),
          Number.isSafeInteger(before) && before > 0 ? sql`${userFollows.id} < ${before}` : undefined,
          or(
            eq(user.profileVisibility, 'public'),
            listViewer ? eq(user.id, listViewer) : undefined,
            listViewer ? and(eq(user.profileVisibility, 'coven'), sql`exists (
              select 1 from ${covenConnections} where ${covenConnections.status} = 'accepted' and (
                (${covenConnections.requesterId} = ${listViewer} and ${covenConnections.receiverId} = ${user.id}) or
                (${covenConnections.receiverId} = ${listViewer} and ${covenConnections.requesterId} = ${user.id})
              )
            )`) : undefined,
          ),
          listViewer ? sql`not exists (
            select 1 from ${communityBlocks} where
              (${communityBlocks.blockerId} = ${listViewer} and ${communityBlocks.blockedId} = ${user.id}) or
              (${communityBlocks.blockedId} = ${listViewer} and ${communityBlocks.blockerId} = ${user.id})
          )` : undefined,
        ))
        .orderBy(desc(userFollows.id))
        .limit(pageSize + 1);
      const members = entries.slice(0, pageSize);
      return res.json({
        members: members.map(({ username, name, image }) => ({ username, name, image })),
        next: entries.length > pageSize ? members[pageSize - 1].followId : null,
      });
    }

    const conn = access.connection;
    const connectionStatus = conn?.status === 'pending'
      ? conn.requesterId === viewerId ? 'pending_sent' : 'pending_received'
      : conn?.status ?? (access.coven ? 'accepted' : null);
    const connectionId = conn?.id ?? null;

    // Coven count (accepted connections)
    const [{ covenCount, followerCount, followingCount }, [following]] = await Promise.all([
      socialCounts(),
      viewerId && !isOwn
        ? db.select({ id: userFollows.id }).from(userFollows).where(and(
            eq(userFollows.followerId, viewerId),
            eq(userFollows.followingId, profile.id),
          )).limit(1)
        : [],
    ]);

    const visibleActivity = access.preview && access.coven
      ? and(postForumAllows(), sharedSourceAllows(), or(eq(communityPosts.audience, 'public'), eq(communityPosts.audience, 'coven')))
      : postAudienceAllows(access.preview ? undefined : viewerId ?? undefined);
    const selected = profile.featuredAbout;
    let featuredAbout = selected;
    if (selected?.kind === 'playlist' && !access.owner) {
      const [item] = await db.select({ visibility: profilePlaylists.visibility, sectionVisibility: profileSoundscapesSettings.visibility })
        .from(profilePlaylists).innerJoin(profileSoundscapesSettings, eq(profileSoundscapesSettings.userId, profile.id))
        .where(and(eq(profilePlaylists.id, selected.id), eq(profilePlaylists.userId, profile.id), eq(profileSoundscapesSettings.enabled, 1))).limit(1);
      if (!item || !access.allows(item.visibility ?? 'private') || !access.allows(item.sectionVisibility ?? 'private')) featuredAbout = null;
    }
    if (selected?.kind === 'spark') {
      const [spark] = await db.select({ audience: communityPosts.audience }).from(communityPosts).where(and(
        eq(communityPosts.id, selected.id), eq(communityPosts.userId, profile.id),
        eq(communityPosts.type, 'spark'), eq(communityPosts.isHidden, false), visibleActivity)).limit(1);
      if (!spark || !access.allows(spark.audience)) featuredAbout = null;
    }
    const dmSettings = isOwn ? await readDmSettings(profile.id) : null;
    const { shareFollowing: _shareFollowing, platformRole: _platformRole, deletionRequestedAt: _deletionRequestedAt, invitePermission, messagePermission: _messagePermission, ...publicProfile } = profile;
    const latestPosts = await db.select({
      id: communityPosts.id, title: communityPosts.title, createdAt: communityPosts.createdAt,
    }).from(communityPosts).where(and(
      eq(communityPosts.userId, profile.id), eq(communityPosts.isHidden, false),
      visibleActivity,
    )).orderBy(desc(communityPosts.createdAt), desc(communityPosts.id)).limit(4);
    res.json({
      latestPosts,
      profile: {
        ...publicProfile, featuredAbout,
        ...(isOwn && dmSettings ? { invitePermission, messagePermission: accountPermission(dmSettings.whoCanMessage),
          hideOnlineStatus: dmSettings.presenceVisibility === 'nobody' } : {}),
        interestTags: !isOwn && profile.profileSections?.some(section => section.id === 'interests' && !section.enabled) ? null : profile.interestTags,
        bio: access.allows(profile.bioVisibility) ? profile.bio : null,
        location: access.allows(profile.locationVisibility) ? profile.location : null,
        sunSign: access.allows(profile.zodiacVisibility) ? profile.sunSign : null,
        moonSign: access.allows(profile.zodiacVisibility) ? profile.moonSign : null,
        risingSign: access.allows(profile.zodiacVisibility) ? profile.risingSign : null,
        socialLinks: access.allows(profile.socialLinksVisibility) ? profile.socialLinks : null,
      },
      connectionStatus, connectionId, isOwn, covenCount, followerCount,
      followingCount,
      isFollowing: !!following, canViewFollowing, canRequestCoven: invitePermission !== 'nobody',
    });
  } catch (err) {
    console.error(JSON.stringify({ event: 'profile.get.error', msg: String(err).slice(0, 400) }));
    res.status(500).json({ error: 'Failed to load profile' });
  }
}