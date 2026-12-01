// @vitest-environment node
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertNewPasswordAllowed, isCommonPassword, isCompromisedPassword, PasswordCheckUnavailable } from './password-security';

const PASSWORD = 'Lantern ridge valley 2074';
const HASH = createHash('sha1').update(PASSWORD.normalize('NFKC'), 'utf8').digest('hex').toUpperCase();
const UNRELATED = 'A'.repeat(35) === HASH.slice(5) ? 'B'.repeat(35) : 'A'.repeat(35);
const fetcher = vi.fn<typeof fetch>();
beforeEach(() => {
  fetcher.mockReset();
  fetcher.mockResolvedValue(new Response(`${UNRELATED}:2\r\n${HASH.slice(5)}:0\r\n`));
  vi.stubGlobal('fetch', fetcher);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('private compromised-password lookup', () => {
  it('sends only five hash characters, requests padding and disallows redirects', async () => {
    expect(await isCompromisedPassword(PASSWORD, fetcher)).toBe(false);
    const [url, options] = fetcher.mock.calls[0];
    expect(String(url)).toBe(`https://api.pwnedpasswords.com/range/${HASH.slice(0, 5)}`);
    expect(new URL(String(url)).search).toBe('');
    expect(options?.headers).toEqual({ 'Add-Padding': 'true', 'User-Agent': 'Spellful Password Security' });
    expect(options?.body).toBeUndefined();
    expect(options?.redirect).toBe('error');
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain(PASSWORD);
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain(HASH);
  });
  it('matches suffixes case-insensitively and only when the count is positive', async () => {
    fetcher.mockResolvedValueOnce(new Response(`${HASH.slice(5).toLowerCase()}:7\r\n${UNRELATED}:0\r\n`));
    expect(await isCompromisedPassword(PASSWORD, fetcher)).toBe(true);
    fetcher.mockResolvedValueOnce(new Response(`${HASH.slice(5)}:0\r\n`));
    expect(await isCompromisedPassword(PASSWORD, fetcher)).toBe(false);
  });
  it.each([
    '', '   \r\n', '<html>temporary error</html>', 'ABC:1', `${UNRELATED}:-1`,
    `${UNRELATED}:1.5`, `${UNRELATED}:9007199254740992`, `${UNRELATED}:1\nmalformed`,
  ])('fails closed for malformed range data (%s)', async body => {
    fetcher.mockResolvedValueOnce(new Response(body));
    await expect(isCompromisedPassword(PASSWORD, fetcher)).rejects.toBeInstanceOf(PasswordCheckUnavailable);
  });
  it('rejects unexpectedly oversized responses', async () => {
    fetcher.mockResolvedValueOnce(new Response('A'.repeat(2_000_001)));
    await expect(isCompromisedPassword(PASSWORD, fetcher)).rejects.toBeInstanceOf(PasswordCheckUnavailable);
  });
  it('fails closed for HTTP failures, network errors and timeouts', async () => {
    fetcher.mockResolvedValueOnce(new Response('Service unavailable', { status: 503 }));
    await expect(isCompromisedPassword(PASSWORD, fetcher)).rejects.toBeInstanceOf(PasswordCheckUnavailable);
    fetcher.mockRejectedValueOnce(new Error('Network unavailable'));
    await expect(isCompromisedPassword(PASSWORD, fetcher)).rejects.toBeInstanceOf(PasswordCheckUnavailable);
    fetcher.mockRejectedValueOnce(new DOMException('Timed out', 'TimeoutError'));
    await expect(isCompromisedPassword(PASSWORD, fetcher)).rejects.toBeInstanceOf(PasswordCheckUnavailable);
  });
});

describe('new-password screening', () => {
  it('rejects malformed types and invalid lengths without contacting the service', async () => {
    for (const value of [undefined, null, 1234, {}, 'short', 'a'.repeat(129)]) {
      await expect(assertNewPasswordAllowed(value)).rejects.toMatchObject({ statusCode: 400, body: { code: 'INVALID_PASSWORD' } });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('rejects common and repeated values even when breach lookup is unavailable', async () => {
    expect(isCommonPassword('PASSWORDPASSWORD')).toBe(true);
    expect(isCommonPassword('ＰＡＳＳＷＯＲＤＰＡＳＳＷＯＲＤ')).toBe(true);
    expect(isCommonPassword('🔮'.repeat(15))).toBe(true);
    await expect(assertNewPasswordAllowed('passwordpassword')).rejects.toMatchObject({ body: { code: 'PASSWORD_COMPROMISED' } });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('rejects known-breached values and never treats an outage as approval', async () => {
    fetcher.mockResolvedValueOnce(new Response(`${HASH.slice(5)}:2\r\n`));
    await expect(assertNewPasswordAllowed(PASSWORD)).rejects.toMatchObject({ statusCode: 400, body: { code: 'PASSWORD_COMPROMISED' } });
    fetcher.mockRejectedValueOnce(new Error('Network unavailable'));
    await expect(assertNewPasswordAllowed(PASSWORD)).rejects.toMatchObject({ statusCode: 503, body: { code: 'PASSWORD_CHECK_UNAVAILABLE' } });
  });
  it('accepts a screened unique passphrase while preserving its spaces', async () => {
    await expect(assertNewPasswordAllowed(PASSWORD)).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
