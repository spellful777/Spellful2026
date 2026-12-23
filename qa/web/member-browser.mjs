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

export async function verifyTarotGroupShare(origin, cookies, circleId, categoryId) {
  return withMobilePage(origin, async (page) => {
    await page.context().addCookies(cookies);
    await page.goto(origin + '/tarot');
    const decline = page.getByRole('button', { name: 'Decline', exact: true });
    if (await decline.isVisible()) await decline.click();
    await page.getByRole('button', { name: /Past · Present · Future/ }).click();
    const intention = 'A private intention for this test';
    await page.getByPlaceholder('What question or area of life are you seeking guidance on?').fill(intention);
    await page.getByRole('button', { name: 'Shuffle the Deck' }).click();
    await page.getByRole('button', { name: 'Draw Cards' }).click();
    await page.getByRole('button', { name: 'Reveal all' }).click();
    await page.getByRole('button', { name: 'Share this reading', exact: true }).click();
    await page.getByRole('link', { name: 'Share to Coven feed' }).waitFor();
    await page.getByRole('link', { name: 'Post to a group' }).click();

    const publish = page.getByRole('button', { name: 'Publish Discussion' });
    assert.ok(await publish.isDisabled(), 'Group publishing requires an explicit group');
    const fieldset = page.getByRole('group', { name: 'Share a tarot reading' });
    const choices = fieldset.getByRole('checkbox');
    assert.equal(await choices.count(), 5);
    await choices.nth(1).uncheck();
    await choices.nth(2).uncheck();
    assert.equal(await fieldset.getByLabel('Include interpretations').isChecked(), false);
    await fieldset.getByLabel('Include interpretations').check();
    await page.getByLabel('Post to', { exact: true }).selectOption(String(circleId));
    await page.getByLabel('Category', { exact: false }).selectOption(String(categoryId));
    await page.getByPlaceholder('Give your post a clear, descriptive title…').fill('My selected card');
    await page.locator('form textarea').first().fill('What would you take from this card?');
    const choice = await page.getByLabel('Post to', { exact: true }).locator('option:checked').innerText();
    const groupName = choice.split(' · ')[0];
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page
      .getByText('Destination: ' + groupName + ' · Circle members', {
        exact: true,
      })
      .waitFor();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.url() === origin + '/api/community/posts'),
      publish.click(),
    ]);
    assert.equal(response.status(), 201);
    const payload = response.request().postDataJSON();
    assert.equal(payload.circleId, circleId);
    assert.equal(payload.sharedReading.cards.length, 1);
    assert.equal(payload.sharedReading.includeInterpretations, true);
    assert.ok(!JSON.stringify(payload).includes(intention));
    const { id } = await response.json();
    await page.waitForURL(origin + '/community/post/' + id);
    await page.getByText('My selected card', { exact: true }).first().waitFor();
    console.log('PASS mobile tarot draw, private intention, selected card, group destination and preview');
    return id;
  });
}

export async function verifyReadingResults(origin, cookies, categoryId) {
  await withMobilePage(origin, async (page) => {
    await page.context().addCookies(cookies);
    async function publish(type, field) {
      await page.getByRole('link', { name: 'Share to Coven feed' }).click();
      const options = page.getByRole('group', {
        name: type === 'astrology' ? 'Share a birth chart' : 'Share a ' + type + ' reading',
      });
      assert.equal(await options.getByLabel('Include interpretations').isChecked(), false);
      await page.getByLabel('Category').selectOption(String(categoryId));
      const [response] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && r.url() === origin + '/api/community/posts'),
        page.getByRole('button', { name: 'Publish Discussion' }).click(),
      ]);
      assert.equal(response.status(), 201, type + ' share');
      const shared = response.request().postDataJSON().sharedReading;
      assert.deepEqual(Object.keys(shared).sort(), [field, 'type', 'includeInterpretations'].sort());
      assert.ok(shared[field].length);
      assert.doesNotMatch(JSON.stringify(shared), /1990|TESTCITY|Private Sample/);
      await page.waitForURL(origin + '/community/post/' + (await response.json()).id);
    }
    await page.goto(origin + '/numerology');
    const decline = page.getByRole('button', { name: 'Decline', exact: true });
    if (await decline.isVisible()) await decline.click();
    await page.locator('#birthdate-input').fill('1990-04-03');
    await page.getByRole('button', { name: 'Discover My Numbers' }).click();
    await publish('numerology', 'numbers');

    await page.goto(origin + '/birth-chart');
    // Supply coordinates locally so this test never sends birth inputs to a geocoder.
    await page.route('https://nominatim.openstreetmap.org/search?**', (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': origin },
        json: [{ lat: '34.0', lon: '-112.0' }],
      }),
    );
    await page.locator('input[name=name]').fill('Private Sample');
    await page.locator('select[name=month]').selectOption('4');
    await page.locator('select[name=day]').selectOption('3');
    await page.locator('input[name=year]').fill('1990');
    await page.locator('input[name=city]').fill('TESTCITY');
    await page.getByRole('button', { name: 'Reveal My Chart' }).click();
    await publish('astrology', 'placements');

    await page.goto(origin + '/runes');
    await page.getByRole('button', { name: 'Cast My Runes' }).click();
    await page.getByRole('button', { name: 'Reveal rune 1', exact: true }).click();
    await publish('rune', 'runes');
    console.log('PASS mobile numerology, birth chart and rune results shared to the feed with private inputs excluded');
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
    await page.getByRole('link', { name: 'View reply', exact: true })
      .and(page.locator('a[href="' + path + '"]')).click();
    await page.waitForURL(origin + path);
    await page
      .locator('#reply-' + replyId)
      .getByText('A pause for reflection.')
      .waitFor();
    await page.getByText('The Hermit', { exact: false }).first().waitFor();
    console.log('PASS mobile member login and notification link to reply and original reading');
  });
}

export async function verifyDefaultFeed(origin, cookies) {
  await withMobilePage(origin, async (page) => {
    await page.context().addCookies(cookies);
    await page.goto(origin + '/account/privacy');
    const select = page.getByLabel('Default Home feed');
    await select.waitFor();
    const decline = page.getByRole('button', { name: 'Decline', exact: true });
    if (await decline.isVisible()) await decline.click();
    assert.equal(await select.inputValue(), 'following');
    await select.selectOption('trending');
    const saved = page.waitForResponse(r => r.url() === origin + '/api/account/privacy-settings' && r.request().method() === 'PATCH');
    await page.getByRole('button', { name: /save/i }).first().click();
    assert.equal((await saved).status(), 200, 'save default feed');
    await page.getByRole('link', { name: 'Open Home feed' }).click();
    const navigation = page.getByRole('navigation', { name: 'Home feed' });
    await navigation.getByRole('button', { name: 'Trending', pressed: true }).waitFor();
    await navigation.getByRole('button', { name: 'Discover' }).click();
    await navigation.getByRole('button', { name: 'Discover', pressed: true }).waitFor();
    await page.reload();
    await navigation.getByRole('button', { name: 'Trending', pressed: true }).waitFor();
    await page.getByText('How your feed works').click();
    await page.getByText(/Each like counts once and each reply counts twice/).waitFor();
    console.log('PASS mobile feed preferences save to the member account and restore on a new visit');
  });
}
