import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '@/server/db/client.js';
import { communityWriteReceipts as receipts } from '@/server/db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export function validWriteToken(token: unknown) {
  return token === undefined || typeof token === 'string' && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(token);
}

// Claim and create in the same transaction, so a lost response can be retried.
export async function communityWrite(viewer:string, token:string | undefined, payload:unknown,
  insert:(tx:Transaction) => Promise<{id:number} | null>) {
  return db.transaction(async tx => {
    if (!token) { const item = await insert(tx); return {item, replay:false, conflict:false}; }
    const digest = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
    const own = and(eq(receipts.userId,viewer),eq(receipts.token,token));
    await tx.insert(receipts).values({userId:viewer,token,digest}).onDuplicateKeyUpdate({set:{token}});
    const [prior] = await tx.select().from(receipts).where(own).for('update');
    if (prior.digest !== digest) return {item:null,replay:false,conflict:true};
    if (prior.itemId) return {item:{id:prior.itemId},replay:true,conflict:false};
    const item = await insert(tx);
    if (item) await tx.update(receipts).set({itemId:item.id}).where(own);
    return {item,replay:false,conflict:false};
  });
}
