// @vitest-environment node
import { expect, it } from 'vitest';
import { render } from './entry-server';

it('renders the reading controls on a cold visit without aborting the Suspense boundary', async () => {
  const result = await render('/runes');
  expect(result.status).toBe(200);
  expect(result.html).toContain('Cast My Runes');
  expect(result.html).not.toContain('data-msg=');
  expect(result.html).not.toContain('<!--$!-->');
});
