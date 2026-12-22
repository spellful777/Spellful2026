// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validateUsernameFormat } from '@/lib/username-rules';
import { mentionsOwl, isOwlReport } from '@/lib/spellful-owl';
import { OWL_BIO, OWL_NAME, OWL_TAG } from '@/lib/owl-identity';
import { faqAnswer, guideAnswer, learningIntent } from './owl-guide';
describe('community owl',()=>{
  it('introduces Hexley and publishes a working private-report example within the profile limit', () => {
    expect(OWL_NAME).toBe('Hexley');
    expect(OWL_BIO).toContain(OWL_NAME);
    expect(OWL_BIO.length).toBeLessThanOrEqual(160);
    expect(OWL_BIO).toContain(`${OWL_TAG} report this`);
    expect(isOwlReport(`${OWL_TAG} report this`)).toBe(true);
  });
  it('allows the reserved account to be tagged, without allowing registration or matching lookalikes',()=>{
    expect(validateUsernameFormat('Spellbot')).toBe('reserved');
    expect(mentionsOwl('Hi, @SpellBot!')).toBe(true);
    expect(mentionsOwl('hello@spellbot.com')).toBe(false);
    expect(validateUsernameFormat('Spellful')).toBe('reserved');
    expect(mentionsOwl('Hi, @SpEllful!')).toBe(true);
    for (const text of ['hello@spellful.com','@spellful123','@spellful-support']) expect(mentionsOwl(text)).toBe(false);
  });
  it('distinguishes private reporting from questions about reporting',()=>{
    for(const text of ['@spellful report this','Please flag this reply @Spellful','@spellful this looks like a scam','@spellful can you report this post?']) expect(isOwlReport(text)).toBe(true);
    for(const text of ['@spellful how do I report this post?', 'Please report this post', '@spellful do not report this post']) expect(isOwlReport(text)).toBe(false);
  });
  it('recognizes learning requests and points to real topic pages',()=>{
    expect(learningIntent.test('I want to learn tarot')).toBe(true);
    expect(learningIntent.test('I love tarot')).toBe(false);
    expect(guideAnswer('I want to learn tarot')?.path).toBe('/learn/tarot/first-reading');
    expect(guideAnswer('Tell me about shadow work')?.path).toBe('/shadow-work');
    expect(guideAnswer('Where is my dream journal?')?.path).toBe('/dream-journal');
  });
  it('answers FAQ matches and leaves ambiguous questions to staff',()=>{
    const faq={id:6,question:'How do I reset my password?',answer:'Open Forgot password on the sign-in page.'};
    expect(faqAnswer('@spellful how do I reset my password?', [faq])?.path).toBe('/community/help/faq#faq-6');
    expect(faqAnswer('what is a rune?', [faq])).toBeUndefined();
    expect(faqAnswer('reset password', [faq,{...faq,id:9}])).toBeUndefined();
    expect(guideAnswer('What is my shipping number?')).toBeUndefined();
  });
});
