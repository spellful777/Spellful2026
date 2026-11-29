import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

async function withMobilePage(origin, check) {
  const browser = await chromium.launch({
    executablePath: process.env.QA_CHROME_PATH,
    channel: process.env.QA_CHROME_PATH ? undefined : 'chrome',
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    // Local integration tests should never contact production or send real email.
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    return await check(page);
  } finally {
    await browser.close();
  }
}

export async function verifyMobileSignup(origin, mailbox) {
  return withMobilePage(origin, async (page) => {
    await page.goto(origin + '/signup');
    const decline = page.getByRole('button', { name: 'Decline', exact: true });
    if (await decline.isVisible()) await decline.click();
    const email = 'pocketmoon@spellful.test';
    const password = randomBytes(24).toString('hex');
    await page.locator('#name').fill('Pocket Moon');
    await page.locator('#username').fill('PocketMoon');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.getByText('That name is available!', { exact: false }).waitFor();
    await page.locator('form button[type=submit]').click();
    const otp = page.locator('[data-input-otp]');
    await otp.waitFor();
    assert.ok(mailbox.get(email), 'Mobile signup email delivered');
    await otp.fill(mailbox.get(email));
    await page.locator('form button[type=submit]').click();
    await page.getByRole('heading', { name: 'Choose your witch' }).waitFor();
    await page.getByRole('button', { name: 'Emerald' }).click();
    await page.getByRole('button', { name: 'Enter Spellful' }).click();
    await page.waitForURL((url) => url.pathname !== '/signup');
    const profile = await page.evaluate(async () => (await fetch('/api/account/profile')).json());
    assert.equal(profile.profile?.username, 'PocketMoon');
    const { user } = await page.evaluate(async () => (await fetch('/api/auth/get-session')).json());
    console.log('PASS mobile browser signup, email verification, username and avatar onboarding');
    return {
      id: user.id,
      username: profile.profile.username,
      email,
      password,
      cookies: await page.context().cookies(),
    };
  });
}

export async function verifyReplyLink(origin, account, postId, replyId) {
  await withMobilePage(origin, async (page) => {
    await page.goto(origin + '/login');
    const decline = page.getByRole('button', { name: 'Decline', exact: true });
    if (await decline.isVisible()) await decline.click();
    await page.locator('#email').fill(account.email);
    await page.locator('#password').fill(account.password);
    const signIn = async () => {
      const [response] = await Promise.all([
        page.waitForResponse((r) => r.url() === origin + '/api/auth/sign-in/email'),
        page.locator('form button[type=submit]').click(),
      ]);
      return response;
    };
    let response = await signIn();
    if (response.status() === 429) {
      const seconds = Number(
        (await response.headerValue('x-retry-after')) || (await response.headerValue('retry-after')) || 12,
      );
      assert.ok(seconds > 0 && seconds <= 120, 'Expected a short local sign-in rate limit');
      await delay((seconds + 1) * 1000);
      response = await signIn();
    }
    assert.equal(response.status(), 200, 'Mobile password sign-in');
    await page.waitForURL((url) => url.pathname !== '/login');
    await page.goto(origin + '/community/notifications');
    const path = '/community/post/' + postId + '#reply-' + replyId;
    await page.locator('a[href="' + path + '"]').click();
    await page.waitForURL(origin + path);
    await page
      .locator('#reply-' + replyId)
      .getByText('A pause for reflection.')
      .waitFor();
    await page.getByText('The Hermit', { exact: false }).first().waitFor();
    console.log('PASS mobile member login and notification link to reply and original reading');
  });
}
