import { encryptedField } from './encrypted-field.js';

type Fields = Record<string, unknown>;
const record = (v: unknown): v is Fields => v !== null && typeof v === 'object' && !Array.isArray(v);

export function isEncryptedDreamWrite(body: Fields): boolean {
  const m = body.metadata;
  const fields = ['title', 'content', 'tags', 'dreamType', 'mood'];
  return body.title === '🔒' && body.content === '' && !body.tags && !body.notes && !body.category
    && record(m) && m.enc === true && fields.slice(0, 3).every(k => encryptedField(m[k]))
    && fields.slice(3).every(k => m[k] === undefined || encryptedField(m[k]))
    && Object.keys(m).every(k => k === 'enc' || fields.includes(k));
}
