import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AreaSelect, PeopleSettings, readPeople } from './PeopleDiscovery';
import { defaults } from '@/lib/people-discovery';

afterEach(()=>{cleanup();vi.unstubAllGlobals();});

it('browsing a region only selects a search filter',()=>{
  const update=vi.fn(), network=vi.fn();
  vi.stubGlobal('fetch',network);
  render(<AreaSelect label="Browse an area" value="" onChange={update}/>);
  fireEvent.change(screen.getByLabelText('Browse an area'),{target:{value:'phoenix-metro'}});
  expect(update).toHaveBeenCalledWith('phoenix-metro');
  expect(network).not.toHaveBeenCalled();
});

it('requires a separate confirmation to list a member in their chosen area',async()=>{
  const saved=vi.fn();
  const network=vi.fn().mockResolvedValue({ok:true});
  vi.stubGlobal('fetch',network);
  render(<PeopleSettings settings={defaults} initial="area" onSaved={saved} onClose={()=>{}}/>);
  const toggle=screen.getByLabelText('List my profile in an area');
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  expect(screen.getByRole('button',{name:'Confirm listing'})).toBeDisabled();
  fireEvent.change(screen.getByLabelText('My listing area'),{target:{value:'phoenix-metro'}});
  expect(network).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Confirm listing'}));
  await waitFor(()=>expect(saved).toHaveBeenCalledTimes(1));
  expect(JSON.parse(network.mock.calls[0][1].body)).toEqual({action:'area',area:'phoenix-metro'});
});

it('does not present a malformed success response as an empty member directory',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({})}));
  await expect(readPeople(new URLSearchParams(),new AbortController().signal)).rejects.toThrow('incomplete response');
});

it('accepts a genuine empty directory with complete discovery settings',async()=>{
  const result={people:[],hasMore:false,settings:defaults};
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>result}));
  await expect(readPeople(new URLSearchParams(),new AbortController().signal)).resolves.toEqual(result);
});

it('retains the server indication that all eligible suggestions are already followed',async()=>{
  const result={people:[{id:'member',following:true}],hasMore:false,settings:defaults,showingExisting:true};
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>result}));
  await expect(readPeople(new URLSearchParams(),new AbortController().signal)).resolves.toEqual(result);
});
