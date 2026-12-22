import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { CommunityPostBody } from './CommunityPostBody';

function render(html: string) {
  return renderToStaticMarkup(<MemoryRouter><CommunityPostBody html={html} /></MemoryRouter>);
}

it('links valid mentions without linking email addresses or code', () => {
  const output = render('<p>Hi @Moon123, contact moon@Moon123.com. <code>@Moon123</code> @Moon123_extra</p>');
  expect(output.match(/href="\/u\/moon123"/g)).toHaveLength(1);
  expect(output).toContain('<code>@Moon123</code>');
});

it('keeps formatted text and safe links without carrying executable markup', () => {
  const output = render('<p onclick="bad()"><strong>ritual</strong> <a href="jav&#x61;script:bad()">link</a> <a href="/community">Coven</a><script>bad()</script></p>');
  expect(output).toContain('<strong>ritual</strong>');
  expect(output).toContain('href="/community"');
  expect(output).not.toMatch(/onclick|javascript|bad\(/);
});

it('renders plain post text literally with newlines, linked tags, mentions and URL fragments', () => {
  const text = 'First <strong>moon</strong>\n@Moon123 #Lúna https://example.org/@Moon123#cycle.';
  const output = renderToStaticMarkup(<MemoryRouter><CommunityPostBody text={text} permalink /></MemoryRouter>);
  expect(output).toContain('First &lt;strong&gt;moon&lt;/strong&gt;\n');
  expect(output).toContain('whitespace-pre-wrap');
  expect(output).toContain('href="/u/moon123"');
  expect(output).toContain('href="/community/search?q=%23L%C3%BAna"');
  expect(output).toContain('href="https://example.org/@Moon123#cycle"');
  expect(output.match(/<a /g)).toHaveLength(3);
});

it('keeps links, code, and reading markup intact when linking rich post text', () => {
  const html = '<a href="/community">#Coven @Moon123</a><code>#Moon</code><section><details><summary>Reading</summary><p>#Tarot</p></details></section>';
  const output = renderToStaticMarkup(<MemoryRouter><CommunityPostBody html={html} permalink /></MemoryRouter>);
  expect(output).toContain('<a href="/community">#Coven @Moon123</a><code>#Moon</code>');
  expect(output).toContain('<section><details><summary>Reading</summary>');
  expect(output).toContain('href="/community/search?q=%23Tarot"');
  expect(output.match(/<a /g)).toHaveLength(2);
});
