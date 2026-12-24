import { sendEmail } from '@/server/email.js';
import { buildEmailHtml, buildEmailText } from './email-template.js';

const html = (value: string) => value.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

/** Says who posted and where. The post's own words stay on the site. */
export async function emailFirstPost(to: string, author: { name: string | null; username: string | null }, postId: number) {
  const name = (author.name ?? '').replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, 60);
  const who = name || (author.username ? '@' + author.username : 'A new member');
  const heading = `${who} shared their first post`;
  const paragraphs = ['A quick reply from you can help them feel at home.'];
  const cta = { label: 'Welcome them', url: `https://spellful.com/community/post/${postId}` };
  const footerNote = 'You get this because you help run Spellful. Turn it off in Account, under Notification Preferences.';
  // One attempt only. The gateway cannot tell a repeat from a new email, and the alert is in Activity too.
  await sendEmail({ to, fromName: 'Spellful', subject: heading, sameDomainFallback: true,
    html: buildEmailHtml({ heading: html(heading), paragraphs, cta, footerNote }),
    text: buildEmailText({ heading, paragraphs, cta, footerNote }) });
}
