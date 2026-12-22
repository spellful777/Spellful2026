import type { Request, Response } from 'express';
import { and, or, eq, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { selectRows } from '../db/select-rows.js';
import { profileGuestbookEntries as notes, profileGuestbookSettings as prefs, user } from '../db/schema.js';
import { getAuthSession } from './auth-session.js';
import { unblockedPair } from './message-alert-policy.js';
import { authorVisible } from './community-post-access.js';
import { profileAudience } from './profile-audience.js';
import { safetyCount } from './peer-metrics.js';

export async function peerHides(req: Request,res: Response) {
  const viewer=(await getAuthSession(req))?.user?.id;
  if (!viewer) return res.sendStatus(401);
  res.set('Cache-Control','private, no-store');
  if(req.method==='GET'){
    const [rows]=await db.execute(sql`SELECT h.member_id AS id, COALESCE(u.username,u.name,'Member') AS name
      FROM peer_hides h JOIN user u ON u.id=h.member_id WHERE h.viewer_id=${viewer}
      AND ${unblockedPair(viewer,sql`h.member_id`)} ORDER BY h.member_id`);
    return res.json({members:rows});
  }
  const {userId,hidden}=req.body??{};
  if(typeof userId!=='string'||!userId||userId.length>36||userId===viewer||typeof hidden!=='boolean') return res.sendStatus(400);
  const [result]=hidden
    ? await db.execute(sql`INSERT IGNORE INTO peer_hides(viewer_id,member_id) SELECT ${viewer},u.id FROM user u WHERE u.id=${userId}
      AND u.deletion_requested_at IS NULL AND ${unblockedPair(viewer,sql`u.id`)}`)
    : await db.execute(sql`DELETE FROM peer_hides WHERE viewer_id=${viewer} AND member_id=${userId}`);
  if(hidden && !result.affectedRows){
    const [check]=await db.execute(sql`SELECT 1 FROM peer_hides WHERE viewer_id=${viewer} AND member_id=${userId}`);
    if(!selectRows(check).length)return res.sendStatus(404);
  }
  if(hidden && result.affectedRows) safetyCount('mute_saved','profile');
  return res.json({hidden});
}

export async function reportContribution(res:Response,viewer:string,type:'guestbook'|'group_message',id:number,reason:string,details:string) {
  if(!Number.isSafeInteger(id)||id<=0)return res.sendStatus(400);
  // Determine the author from the visible object. Never trust a supplied profile or sender ID.
  const result=await db.transaction(async tx=>{
    await tx.execute(sql`SELECT id FROM user WHERE id=${viewer} FOR UPDATE`);
    let author:string|undefined;
    if(type==='group_message'){
      const [rows]=await tx.execute(sql`SELECT m.sender_id FROM group_messages m JOIN group_members v
        ON v.group_id=m.group_id AND v.user_id=${viewer} AND v.left_at IS NULL
        WHERE m.id=${id} AND m.deleted_at IS NULL AND m.system_message IS NULL
          AND m.id>v.history_after_id AND m.created_at>=v.history_visible_from
          AND ${unblockedPair(viewer,sql`m.sender_id`)} FOR UPDATE`);
      author=selectRows<{sender_id:string}>(rows)[0]?.sender_id;
    }else{
      const [note]=await tx.select({id:user.id,profileVisibility:user.profileVisibility,sections:user.profileSections,
        author:notes.authorUserId,visibility:prefs.visibility}).from(notes)
        .innerJoin(user,eq(user.id,notes.profileUserId)).innerJoin(prefs,eq(prefs.userId,user.id))
        .where(and(eq(notes.id,id),or(eq(notes.profileUserId,viewer),and(eq(notes.moderationState,'approved'),eq(prefs.enabled,1),authorVisible(notes.authorUserId,viewer))))).limit(1);
      if(!note)return null;
      const access=await profileAudience(note, viewer, undefined);
      if(!access?.allowed || (!access.owner && (note.sections?.some(section=>section.id==='guestbook'&&!section.enabled)
        || (note.visibility!=='public' && !(note.visibility==='coven'&&access.coven)))))return null;
      author=note.author;
    }
    if(!author || viewer===author)return null;
    const [prior]=await tx.execute(sql`SELECT id FROM community_reports WHERE reporter_id=${viewer}
      AND target_type=${type} AND target_id=${id} AND status='pending' LIMIT 1 FOR UPDATE`);
    const existing=selectRows<{id:number}>(prior)[0];
    if(existing)return {caseId:existing.id,duplicate:true};
    const [saved]=await tx.execute(sql`INSERT INTO community_reports(reporter_id,target_type,target_id,target_string_id,reason,details,status)
      VALUES(${viewer},${type},${id},${author},${reason},${details},'pending')`);
    return {caseId:saved.insertId,duplicate:false};
  });
  if(!result)return res.status(404).json({error:'Item unavailable.'});
  if(!result.duplicate)safetyCount('report_saved',type==='guestbook'?'guestbook':'group');
  return res.status(result.duplicate?200:201).json({ok:true,...result});
}
