/** Fill missing social-card fields from Helmet's already-escaped page metadata.
 * Never override intentional per-page tags or interpolate unescaped text. */
export function completeSocialHead(head: string): string {
  const tags = head.match(/<(?:meta|link)\b[^>]*>/gi) ?? [];
  function value(attr: string, key: string, result: string) {
    const tag = tags.find(s => s.includes(attr + '="' + key + '"'));
    return tag?.match(new RegExp('\\b' + result + '="([^"]*)"'))?.[1];
  }
  const title = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const description = value('name', 'description','content');
  const canonical = value('rel', 'canonical','href');
  const pairs: Array<[string,string,string|undefined]> = [
    ['property','og:title',title], ['property','og:description',description],
    ['property','og:url',canonical], ['property','og:type',canonical ? 'website' : undefined],
    ['name','twitter:title',value('property','og:title','content') ?? title],
    ['name','twitter:description',value('property','og:description','content') ?? description],
  ];
  const extra = pairs.filter(([attr,key,content]) => content && !tags.some(s => s.includes(attr+'="'+key+'"')))
    .map(([attr,key,content]) => '<meta ' + attr + '="' + key + '" content="' + content!.replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '"/>');
  return [head,...extra].filter(Boolean).join('\n');
}
