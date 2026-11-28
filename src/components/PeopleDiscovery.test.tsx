import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AreaSelect, PeopleSettings } from './PeopleDiscovery';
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
