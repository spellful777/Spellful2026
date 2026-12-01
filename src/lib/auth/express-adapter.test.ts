// @vitest-environment node
import express from 'express';
import request from 'supertest';
import { expect, it } from 'vitest';
import { toWebRequest } from './express-adapter';

function app() {
  const server = express();
  server.use(express.json());
  server.use(express.urlencoded({ extended: false }));
  server.use(async (req, res) => {
    const web = toWebRequest(req);
    res.json({ url: web.url, headers: Object.fromEntries(web.headers), body: await web.text(), ip: req.ip });
  });
  return server;
}

it('preserves provider form encoding instead of disguising it as JSON', async () => {
  const response = await request(app()).post('/api/auth/callback/apple').type('form')
    .send({ code: 'fixture + value', state: 'state with spaces' });
  expect(response.body.headers['content-type']).toContain('application/x-www-form-urlencoded');
  expect(Object.fromEntries(new URLSearchParams(response.body.body))).toEqual({
    code: 'fixture + value', state: 'state with spaces',
  });
});

it('uses Express proxy trust for the protocol and rate-limit address', async () => {
  const response = await request(app()).post('/api/auth/sign-in/email')
    .set('x-forwarded-proto', 'https').set('x-forwarded-for', '198.51.100.1')
    .set('x-real-ip', '198.51.100.2').set('cf-connecting-ip', '198.51.100.3')
    .set('x-spellful-client-ip', '198.51.100.4').send({ fixture: true });
  expect(response.body.url).toMatch(/^http:/);
  expect(response.body.headers['x-spellful-client-ip']).toBe(response.body.ip);
  for (const name of ['x-forwarded-for', 'x-real-ip', 'cf-connecting-ip']) {
    expect(response.body.headers[name]).toBeUndefined();
  }
  expect(JSON.parse(response.body.body)).toEqual({ fixture: true });
});
