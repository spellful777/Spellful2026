import { joinPath } from '@/lib/join-path';
import '@/styles/people-discovery.css';
import discoverySettingsLogo from '@/assets/discovery-settings.png';
import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { MoreHorizontal, MapPin, Check, SlidersHorizontal } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import FollowMember from './FollowMember';
import { OfficialAccountBadge } from './OfficialAccountBadge';
import { uploadedMediaUrl } from '@/lib/native-api';
import { areas, interests, isArea, peoplePath, type Area, type DiscoverySettings, type Person, type PeopleResult } from '@/lib/people-discovery';

export async function readPeople(params: URLSearchParams, signal: AbortSignal): Promise<PeopleResult> {
  const r = await fetch('/api/community/people?' + params,{credentials:'include',cache:'no-store',signal});
  if (!r.ok) throw Error('People could not be loaded.');
  const data = await r.json();
  if (!data || !Array.isArray(data.people) || typeof data.hasMore !== 'boolean' || !data.settings || !Array.isArray(data.settings.topics)) {
    throw Error('People discovery returned an incomplete response.');
  }
  return data;
}
export async function changePeople(change: object) {
  const r = await fetch('/api/community/people',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)});
  if (!r.ok) throw Error('Your change could not be saved. Try again.');
}
const guestHidden = new Set<string>();
try { for (const id of JSON.parse(sessionStorage.getItem('spellful:people-hidden') || '[]')) guestHidden.add(id); } catch { /* storage is optional */ }
export function guestDismissed(id: string) { return guestHidden.has(id); }
export async function dismissPerson(id:string, viewer:string | undefined, undo=false) {
  if (viewer) return changePeople({action:undo?'undo':'hide',id});
  if (undo) guestHidden.delete(id); else guestHidden.add(id);
  try {sessionStorage.setItem('spellful:people-hidden',JSON.stringify([...guestHidden]));} catch { /* current session still has the selection */ }
}
export function AreaSelect({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}) {
  return <label className="people-field"><span>{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">Choose a metro area or region</option>{Object.entries(areas).map(([key,name])=><option value={key} key={key}>{name}</option>)}
  </select></label>;
}

export function PeopleSettings({settings,onClose,onSaved,initial='interests'}:{settings:DiscoverySettings;onClose:()=>void;onSaved:()=>void;initial?:'interests'|'area'}) {
  const [pane,setPane]=useState(initial);
  const [chosen,setChosen]=useState(settings.topics);
  const [personal,setPersonal]=useState(settings.personalized);
  const [listed,setListed]=useState(!!settings.listedArea);
  const [area,setArea]=useState<Area|''>(settings.listedArea || '');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function save() {
    setBusy(true);setError('');
    try {
      await changePeople(pane==='interests' ? {action:'interests',topics:chosen,personalized:personal}
        : {action:'area',area:listed?area:null});
      onSaved();onClose();
    } catch {setError('Your settings could not be saved. Try again.');} finally {setBusy(false);}
  }
  return <Dialog open onOpenChange={open=>!open&&!busy&&onClose()}><DialogContent className="people-sheet">
    <DialogTitle className="pr-10">
      <img className="block h-auto w-52 max-w-full" src={discoverySettingsLogo} width={882} height={302} alt="Discovery settings" />
    </DialogTitle>
    <DialogDescription>Choose how people discovery works for you.</DialogDescription>
    <div className="people-tabs"><button aria-pressed={pane==='interests'} onClick={()=>setPane('interests')}>Your interests</button>
      <button aria-pressed={pane==='area'} onClick={()=>setPane('area')}>Area listing</button></div>
    {pane==='interests' ? <>
      <label className="people-check"><input type="checkbox" checked={personal} onChange={e=>setPersonal(e.target.checked)}/>Personalize my suggestions</label>
      <p>Choose the practices you want to discover. These choices stay private.</p>
      <div className="people-chips">{interests.map(t=><button key={t} aria-pressed={chosen.includes(t)} onClick={()=>setChosen(old=>old.includes(t)?old.filter(v=>v!==t):[...old,t])}>{chosen.includes(t)&&<Check size={14}/>} {t}</button>)}</div>
    </> : <>
      <label className="people-check"><input type="checkbox" checked={listed} onChange={e=>setListed(e.target.checked)} />List my profile in an area</label>
      {listed ? <><AreaSelect value={area} onChange={v=>setArea(isArea(v)?v:'')} label="My listing area"/>
        {area && <p>Others will see “Listed in {areas[area]}” when your profile is public and discoverable.</p>}</>
        : <p>You can browse any area while your own profile is unlisted.</p>}
    </>}
    {error&&<p role="alert">{error}</p>}
    <button className="people-primary" disabled={busy||(pane==='area'&&listed&&!area)} onClick={save}>
      {busy?'Saving…':pane==='interests'?'Save interests':listed?'Confirm listing':'Save as unlisted'}</button>
    <button className="people-link" disabled={busy} onClick={onClose}>Cancel</button>
  </DialogContent></Dialog>;
}

export function PersonRow({person,onHide,onEdit}:{person:Person;onHide:(p:Person)=>void;onEdit?:()=>void}) {
  const [why,setWhy]=useState(false);
  const whyAfterMenu=useRef(false);
  const menuButton=useRef<HTMLButtonElement>(null);
  const path='/u/'+encodeURIComponent(person.username || '~'+person.id);
  return <article className="people-row">
    <Link to={path} className="people-person"><img src={uploadedMediaUrl(person.image)} alt="" loading="lazy"/>
      <span><strong>{person.name}<OfficialAccountBadge official={person.authorOfficial} /></strong>{person.username&&<small>@{person.username}</small>}<span className="people-reason">{person.reason}</span></span></Link>
    <FollowMember author={person.id} name={person.name} initial={person.following}/>
    <DropdownMenu><DropdownMenuTrigger asChild><button ref={menuButton} className="people-more" aria-label={'Options for '+person.name}><MoreHorizontal size={18}/></button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={event=>{
        if(whyAfterMenu.current){event.preventDefault();whyAfterMenu.current=false;setWhy(true);}
      }}><DropdownMenuItem onSelect={()=>{whyAfterMenu.current=true;}}>Why this account?</DropdownMenuItem>
        <DropdownMenuItem onSelect={()=>onHide(person)}>Hide suggestion</DropdownMenuItem>
        <DropdownMenuItem asChild><Link to={path}>View profile</Link></DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    <Dialog open={why} onOpenChange={setWhy}><DialogContent className="people-sheet" onCloseAutoFocus={event=>{event.preventDefault();menuButton.current?.focus();}}>
      <DialogTitle>Why this account?</DialogTitle><DialogDescription>{person.name} · {person.reason}</DialogDescription><p>{person.detail}</p>
      {onEdit ? <button className="people-link" onClick={()=>{setWhy(false);onEdit();}}>Edit interests</button>
        : <Link to="/community/discover?settings=interests" className="people-link">Discovery interests</Link>}
      <button className="people-link" onClick={()=>{setWhy(false);onHide(person);}}>Hide suggestion</button>
    </DialogContent></Dialog>
  </article>;
}

export function RelatedPeople({source,viewer}:{source:string;viewer?:string}) {
  const client=useQueryClient();
  const [undo,setUndo]=useState<Person|null>(null);
  const [error,setError]=useState('');
  const params=new URLSearchParams({source,limit:'2'});
  if(viewer) params.set('member','1');
  const query=useQuery({queryKey:['people',viewer??'guest','related',source],queryFn:({signal})=>readPeople(params,signal)});
  const people=query.data?.people.filter(p=>viewer || !guestDismissed(p.id)) ?? [];
  async function hide(person:Person,restore=false) {
    try {
      await dismissPerson(person.id,viewer,restore);setUndo(restore?null:person);setError('');
      await client.invalidateQueries({queryKey:['people',viewer??'guest']});
    } catch {setError('Could not update this suggestion. Try again.');}
  }
  if(!people.length&&!undo&&!error) return null;
  return <section className="people-related"><header><h3>Related accounts</h3>{query.data?.relatedTopic&&<Link to={peoplePath(query.data.relatedTopic)}>See all</Link>}</header>
    {people.map(p=><PersonRow key={p.id} person={p} onHide={person=>void hide(person)}/>)}
    {undo&&<p role="status">Suggestion hidden. <button onClick={()=>void hide(undo,true)}>Undo</button></p>}{error&&<p role="alert">{error}</p>}
  </section>;
}
export function SettingsButton({open}:{open:()=>void}) {
  return <button type="button" className="people-more" aria-label="Discovery settings" onClick={open}><SlidersHorizontal size={19}/></button>;
}
export function MemberSignIn() {
  const location=useLocation();
  return <Link className="people-link" to={joinPath(location.pathname+location.search)}>Join free to personalize discovery</Link>;
}
export function AreaHelp(){return <p className="people-help"><MapPin size={15}/> Browse this area without listing your profile.</p>;}
