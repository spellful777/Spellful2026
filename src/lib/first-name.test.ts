import { expect, it } from 'vitest';
import { firstName } from './first-name';

it.each([
  ['Juniper Vale', 'Juniper'], ['  Zoë  ', 'Zoë'], ['The Moon Witch', 'The Moon Witch'],
  ['', null], ['   ', null], [null, null], [undefined, null],
])('greets %j as %j', (name, greeting) => expect(firstName(name)).toBe(greeting));
