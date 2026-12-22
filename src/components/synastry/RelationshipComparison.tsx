import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { Heart, Users, Printer, Download, Share2, Pencil } from 'lucide-react';
import { ReadingFeedShare } from '@/components/ReadingFeedShare';
import BirthDetails, {emptyBirth,readBirth,type BirthFields} from './BirthDetails';
import { comparisonWheelSvg, type ConnectionMode } from '@/lib/comparison-wheel';
import { buildRelationshipReport, type RelationshipReport } from '@/lib/relationship-report';
import './relationship-comparison.css';

function PlacementTable({report:r}:{report:RelationshipReport}) {
  return <table className="compat-table"><thead><tr>{['Point',...r.people].map((x,i) => <th key={i} scope="col">{x}</th>)}</tr></thead>
    <tbody>{r.placements.map(([point,a,b]) => <tr key={point}><th scope="row">{point}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table>;
}
function Wheel({report:r}:{report:RelationshipReport}) {
  return <figure className="compat-wheel"><img width="360" height="360" alt="Two natal charts on a shared zodiac wheel"
    src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(comparisonWheelSvg(r.wheel))} />
    <figcaption><span>Inner gold · {r.people[0]}</span><span>Outer lavender · {r.people[1]}</span></figcaption></figure>;
}
function Report({report:r, edit}:{report:RelationshipReport;edit:()=>void}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [pdf,setPdf] = useState<{file:File; actions:typeof import('@/lib/relationship-pdf')} | null>(null);
  const [pdfError,setPdfError] = useState(''), [attempt,setAttempt] = useState(0);
  useEffect(() => {heading.current?.focus({preventScroll:true}); heading.current?.scrollIntoView({block:'start'});},[]);
  useEffect(() => {
    let active = true; setPdf(null); setPdfError('');
    import('@/lib/relationship-pdf').then(async actions => ({actions,file:await actions.relationshipPdf(r)}))
      .then(value => {if(active) setPdf(value);}).catch(() => {if(active) setPdfError('The PDF could not be prepared. Try again or use Print report.');});
    return () => {active=false;};
  },[r,attempt]);
  async function shareFile() {
    if (!pdf) return;
    try { await pdf.actions.sharePdf(pdf.file); }
    catch (e) {
      if ((e as Error).name !== 'AbortError' && !/cancel/i.test((e as Error).message)) setPdfError('Could not open sharing. Use Save PDF or Print report to keep a copy.');
    }
  }
  const native = Capacitor.isNativePlatform();
  const print = <article className="compat-print">
    <p>Spellful · Two-chart reading</p><h1>{r.title}</h1><h2>{r.people.join(' & ')}</h2>
    {r.birthLines.map(line => <p key={line}>{line}</p>)}<p>{r.overview}</p><Wheel report={r} />
    <h2>Natal placements</h2><PlacementTable report={r} />
    {r.sections.map(s => <section key={s.title}><h2>{s.title}</h2>{s.intro && <p>{s.intro}</p>}{s.entries.map(e =>
      <div key={e.title}><h3>{e.title}</h3><p>{e.text}</p></div>)}</section>)}
  </article>;
  return <section className="compat-report">
    <div className="compat-intro"><p className="compat-kicker">{r.title}</p><h2 ref={heading} tabIndex={-1}>{r.people.join(' & ')}</h2>
      <button className="compat-edit" type="button" onClick={edit}><Pencil size={15}/> Edit birth details</button></div>
    <div className="compat-snapshot"><Wheel report={r}/><div><h3>Your connection at a glance</h3><p>{r.overview}</p></div></div>
    <div className="compat-actions"><ReadingFeedShare reading={r.wheel} label="Share to Coven"/>
      {!native && <button type="button" onClick={() => window.print()}><Printer size={16}/> Print report</button>}
      <button type="button" disabled={!pdf} onClick={() => native ? void shareFile() : pdf && pdf.actions.downloadPdf(pdf.file)}>
        <Download size={16}/>{pdf ? (native ? 'Save or print PDF' : 'Save PDF') : 'Preparing PDF…'}</button>
      {pdf && pdf.actions.canSharePdf(pdf.file) && !native && <button type="button" onClick={() => void shareFile()}><Share2 size={16}/> Share PDF</button>}
    </div>
    <p className="compat-note">The Coven preview includes both chart rings. The private PDF includes both birth records and the full reading. You can attach it to an email.</p>
    {pdfError && <p role="alert">{pdfError} <button className="underline" onClick={() => setAttempt(n => n+1)}>Retry PDF</button></p>}
    <details className="compat-fold"><summary>Natal placements</summary><PlacementTable report={r} /></details>
    {r.sections.map(section => <details className="compat-fold" key={section.title}><summary>{section.title}</summary>
      <div>{section.intro && <p>{section.intro}</p>}{section.entries.map(e => <section key={e.title}><h4>{e.title}</h4><p>{e.text}</p></section>)}</div>
    </details>)}
    {createPortal(print,document.body)}
  </section>;
}
export default function RelationshipComparison() {
  const [forms,setForms] = useState<[BirthFields,BirthFields]>([{...emptyBirth},{...emptyBirth}]);
  const [mode,setMode] = useState<ConnectionMode>('romantic'), [step,setStep] = useState(0);
  const [error,setError] = useState(''), [report,setReport] = useState<RelationshipReport|null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  function go(index:number) {
    setError(''); setStep(index);
    requestAnimationFrame(() => heading.current?.focus());
  }
  function submit(e:FormEvent) {
    e.preventDefault();
    try {
      readBirth(forms[step]);
      if (step === 0) {go(1);return;}
      const result = buildRelationshipReport(readBirth(forms[0]), readBirth(forms[1]), mode);
      setError(''); setReport(result);
    } catch(e) {setError((e as Error).message);}
  }
  if (report) return <Report report={report} edit={() => {setReport(null); go(0);}} />;
  return <section className="compat-form">
    <div className="compat-mode" aria-label="Relationship type" role="group">
      {(['romantic','friendship'] as const).map(m => <button type="button" key={m} onClick={() => setMode(m)} aria-pressed={mode===m}>
        {m==='romantic' ? <Heart size={17}/> : <Users size={17}/>} {m==='romantic' ? 'Romantic' : 'Friendship'}</button>)}
    </div>
    <form onSubmit={submit}><div className="compat-step"><div><p className="compat-kicker">Birth details · {step+1} of 2</p>
      <h2 tabIndex={-1} ref={heading}>{step===0 ? 'First person' : 'Second person'}</h2></div>
      <div aria-hidden="true" className={'compat-progress step-'+step}><i/><i/></div></div>
      <BirthDetails key={step} form={forms[step]} person={step===0 ? 'First person' : 'Second person'} change={f => {
        setForms(previous => step===0 ? [f,previous[1]] : [previous[0],f]); setError('');
      }}/>
      {error && <p role="alert" className="compat-error">{error}</p>}
      <div className="compat-submit">{step===1 && <button type="button" onClick={() => go(0)}>Back</button>}
        <button type="submit">{step===0 ? 'Continue to second person' : 'Compare birth charts'}</button></div>
    </form>
    <p className="compat-source">City data from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
  </section>;
}
