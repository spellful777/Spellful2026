import { afterEach, describe, expect, it, vi } from 'vitest';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
const { select, where, limit, orderBy } = vi.hoisted(() => ({
  select: vi.fn(), where: vi.fn(), limit: vi.fn(), orderBy: vi.fn(),
}));
vi.mock('../db/client', () => ({db: {select}}));
import { getPublicSpell, getPublicSpellRoutes, isPublicSpellSlug } from './public-spell-seo';

afterEach(() => vi.clearAllMocks());

describe('approved public spell SEO', () => {
  it('loads only the approved spell and projects public content, not member or moderation data', async () => {
    select.mockReturnValue({from: () => ({where})});
    where.mockReturnValue({limit});
    limit.mockResolvedValueOnce([{id: 1, slug: 'test-spell', title:'Test Spell', purpose:'Reflection', materials:[],steps:[],subtitle:null,moonPhase:null,bestTiming:null,safetyNotes:null,herbCorrespondences:null,crystalCorrespondences:null,elementCorrespondences:null,isFeatured:null}]);
    const result = await getPublicSpell('test-spell');
    expect(result?.spell.title).toBe('Test Spell');
    expect(result?.reviews).toEqual([]);
    expect(result?.userState).toEqual({reviewId:null,rating:null,saved:false});
    expect(Object.keys(select.mock.calls[0][0])).not.toEqual(expect.arrayContaining(['submittedByUserId','rejectionReason']));
    expect(Object.keys(select.mock.calls[0][0])).not.toContain('submittedByUserId');
    expect(Object.keys(select.mock.calls[0][0])).not.toContain('rejectionReason');
    const query = new MySqlDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(query.params).toContain('approved');
    expect(query.params).toContain('test-spell');
    limit.mockResolvedValueOnce([]);
    expect(await getPublicSpell('unapproved-spell')).toBeNull();
  });
  it('generates a bounded sitemap from only approved slugs', async () => {
    select.mockReturnValue({from: () => ({where})});
    where.mockReturnValue({orderBy});
    orderBy.mockReturnValue({limit});
    limit.mockResolvedValueOnce([{slug:'test-spell'},{slug:'submit'},{slug:'private/path'}]);
    expect(await getPublicSpellRoutes()).toEqual([{path:'/spells/test-spell'}]);
    expect(Object.keys(select.mock.calls[0][0])).toEqual(['slug']);
    expect(new MySqlDialect().sqlToQuery(where.mock.calls[0][0]).params).toContain('approved');
    expect(limit).toHaveBeenCalledWith(10000);
  });
  it.each(['submit','../private','bad/slug','', 'spaces here'])('rejects non-public slug %s', slug => {
    expect(isPublicSpellSlug(slug)).toBe(false);
  });
});
