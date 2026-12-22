import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BlockUserSheet } from './BlockUserSheet';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('only removes a member after a confirmed restriction, including a retry', async () => {
  const request = vi.fn().mockResolvedValueOnce(new Response('{}', {status:503}))
    .mockResolvedValueOnce(Response.json({blocked:false}))
    .mockResolvedValueOnce(Response.json({blocked:true}));
  vi.stubGlobal('fetch',request);
  const close = vi.fn();
  const done = vi.fn();
  render(<BlockUserSheet open onOpenChange={close} displayName="Member" userId="target" onBlocked={done}/>);
  for (let i=0;i<2;i++) {
    fireEvent.click(screen.getByRole('button',{name:'Restrict Member'}));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
  }
  fireEvent.click(screen.getByRole('button',{name:'Restrict Member'}));
  await waitFor(()=>expect(done).toHaveBeenCalledTimes(1));
  expect(close).toHaveBeenCalledWith(false);
});
