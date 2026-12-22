import { authorOfficial } from '@/server/lib/official-author.js';
import { communityReplies, user } from '@/server/db/schema.js';
import { memberAvatar } from './member-avatar.js';

export const replyPreviewFields = {
  id: communityReplies.id,
  parentId: communityReplies.parentId,
  body: communityReplies.body,
  sparkMedia: communityReplies.sparkMedia, gifUrl: communityReplies.gifUrl,
  createdAt: communityReplies.createdAt,
  userId: communityReplies.userId,
  name: user.name,
  authorOfficial,
  username: user.username,
  image: memberAvatar.as('preview_image'),
  authorFrame: user.avatarFrame,
  authorPreset: user.avatarPreset,
};
