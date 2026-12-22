// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateDailyHoroscope } from '@/lib/horoscope-engine';
import { horoscopeSnapshot } from '@/lib/spark-reading';

const mocks = vi.hoisted(() => ({ session: vi.fn(), spell: vi.fn(), insert: vi.fn(), first: vi.fn(), owl: vi.fn() }));
vi.mock('@/server/lib/auth-session.js', () => ({ getAuthSession: mocks.session }));
vi.mock('@/server/lib/community-owl.js', () => ({ claimFirstPost: mocks.first, owlConversation: mocks.owl }));
vi.mock('@/server/lib/owl-report.js', () => ({ receiveOwlReport: vi.fn() }));
vi.mock('@/server/lib/community-mention-notifications.js', () => ({ notifyCommunityMentions: vi.fn() }));
vi.mock('@/server/db/client.js', () => ({
  db: { select: (fields: Record<string, unknown>) => ({ from: () => ({ where: () => ({
    limit: mocks.spell, orderBy: () => ({ limit: async () => [{ id: 1 }] }),
  }) }) }) },
}));
vi.mock('@/server/lib/community-write.js', () => ({
  validWriteToken: () => true,
  communityWrite: async (_viewer: string, _token: unknown, _body: unknown, insert: (tx: unknown) => Promise<unknown>) => ({
    item: await insert({ insert: () => ({ values: (value: unknown) => {
      mocks.insert(value);
      return { $returningId: async () => [{ id: 42 }] };
    } }) }), conflict: false,
  }),
}));
import handler from './POST';
const app = express();
app.use(express.json());
app.post('/api/community/posts',handler);
const forecast = horoscopeSnapshot(generateDailyHoroscope('Aries','2026-12-01','Leo','Virgo'));
const resource = {type:'resource',path:'/spells/candle-ritual',title:'Client title'};
beforeEach(()=> {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue({user:{id:'fixture-member'}});
  mocks.spell.mockResolvedValue([{title:'Approved candle ritual'}]);
  mocks.first.mockResolvedValue(false);
});
describe('share a result to the feed API',()=>{
  it('publishes the canonical horoscope with no caption or forum and returns its actual post ID',async()=>{
    const res=await request(app).post('/api/community/posts').send({type:'spark',body:'',audience:'public',sparkTopic:'Astrology',sparkReading:forecast}).expect(201);
    expect(res.body).toEqual({id:42});
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({type:'spark',forumPost:false,body:'',title:'',audience:'public',sparkReading:forecast}));
    expect(mocks.insert.mock.calls[0][0].sparkReading).not.toHaveProperty('moonContext');
    expect(mocks.insert.mock.calls[0][0].sparkReading).not.toHaveProperty('risingContext');
  });
  it('checks public spell approval and uses the canonical library title',async()=>{
    await request(app).post('/api/community/posts').send({type:'spark',body:'',sparkReading:resource}).expect(201);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({sparkReading:{...resource,title:'Approved candle ritual'}}));
    mocks.insert.mockClear();mocks.spell.mockResolvedValueOnce([]);
    await request(app).post('/api/community/posts').send({type:'spark',body:'',sparkReading:resource}).expect(404);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
  it('rejects fabricated forecasts, private resource paths and unauthenticated posting',async()=>{
    for(const sparkReading of [{...forecast,body:'modified forecast'},{...resource,path:'/grimoire?entry=42'}]){
      await request(app).post('/api/community/posts').send({type:'spark',body:'',sparkReading}).expect(400);
    }
    mocks.session.mockResolvedValueOnce(null);
    await request(app).post('/api/community/posts').send({type:'spark',body:'',sparkReading:forecast}).expect(401);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
