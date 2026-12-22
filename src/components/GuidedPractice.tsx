import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { Pause, Play } from 'lucide-react';
import { feel, useSensory } from '@/lib/sensory';
import { setRitualActivity } from '@/lib/spell-native';
import { RITUAL_DURATION, breathAt, remainingAt, timerText } from '@/lib/ritual-clock';
import './guided-practice.css';

const LIGHT_MS = 850;
const MEDITATION_MS = 5 * 60_000;

function Candle({ lit, fullness }: { lit: boolean; fullness: number }) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className="ritual-candle">
      <defs>
        <linearGradient id={id + '-wax'}>
          <stop stopColor="#ae7c64" /><stop offset=".4" stopColor="#ffe9bd" /><stop offset="1" stopColor="#d4986d" />
        </linearGradient>
        <radialGradient id={id + '-halo'}>
          <stop stopColor="#ffce70" stopOpacity=".55" /><stop offset="1" stopColor="#ed892d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="56" stroke="#dbc6ff" strokeOpacity=".24" fill="none" />
      {lit && (
        <g className="ritual-orbit" style={{ transform: 'scale(' + (.67 + fullness * .33) + ')' }}>
          <circle cx="60" cy="60" r="54" stroke="#ffe0a3" strokeOpacity=".84" fill={'url(#' + id + '-halo)'} />
          <circle cx="60" cy="60" r="50" stroke="#ffe0a3" strokeOpacity=".6" strokeDasharray="1 5.28" fill="none" />
        </g>
      )}
      <g fill="#ffde99">
        <path d="M31 38q1 6 5 7-4 1-5 7-1-6-5-7 4-1 5-7Zm55 21q1 5 4 6-3 1-4 6-1-5-4-6 3-1 4-6Z" />
        <circle cx="84" cy="35" r="1.6" /><circle cx="35" cy="72" r="1.2" />
      </g>
      <ellipse cx="60" cy="90" rx="24" ry="4" fill="#473041" stroke="#e0ae66" />
      <path d="M47 54h26v34c0 4-26 4-26 0Z" fill={'url(#' + id + '-wax)'} />
      <path d="M47 54c0 9 7 2 7 13 0 6 5 6 5 0v-4c0-8 14 0 14-9Z" fill="#ffedbc" />
      <ellipse cx="60" cy="54" rx="13" ry="3" fill="#f8cd8f" />
      <path d="M60 54q1-4-1-7" stroke="#523449" strokeWidth="2" strokeLinecap="round" fill="none" />
      {lit && (
        <g className="ritual-flame">
          <circle cx="60" cy="38" r="31" fill={'url(#' + id + '-halo)'} />
          <path d="M60 49C42 43 61 29 58 20c13 14 13 25 2 29Z" fill="#ffae4a" />
          <path d="M60 49q-8-4 1-16 8 13-1 16Z" fill="#fff5c6" />
        </g>
      )}
    </svg>
  );
}

function Wick({ light }: { light: () => void }) {
  const [holding, setHolding] = useState(false);
  const hold = useRef<number | undefined>(undefined);
  useEffect(() => {
    const cancel = () => {
      window.clearTimeout(hold.current);
      setHolding(false);
    };
    document.addEventListener('visibilitychange', cancel);
    return () => {
      window.clearTimeout(hold.current);
      document.removeEventListener('visibilitychange', cancel);
    };
  }, []);
  function release() {
    window.clearTimeout(hold.current);
    hold.current = undefined;
    setHolding(false);
  }
  function press(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    release();
    setHolding(true);
    hold.current = window.setTimeout(() => {
      if (document.hidden) release();
      else light();
    }, LIGHT_MS);
  }
  return (
    <button
      type="button"
      className="ritual-wick"
      aria-label="Light candle"
      onPointerDown={press}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onBlur={release}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => { if (event.detail === 0) light(); }}
    >
      <Candle lit={false} fullness={0} />
      {holding && <span className="ritual-kindling" style={{ animationDuration: LIGHT_MS + 'ms' }} />}
    </button>
  );
}

type Stage = 'unlit' | 'ready' | 'running' | 'paused' | 'complete';

export function GuidedPractice({ question }: { question: string }) {
  const { animations, reduced } = useSensory();
  const animate = animations && !reduced;
  const [stage, setStage] = useState<Stage>('unlit');
  const [remaining, setRemaining] = useState(RITUAL_DURATION);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [quiet, setQuiet] = useState(false);
  const duration = quiet ? MEDITATION_MS : RITUAL_DURATION;
  const { inhale, fullness, time } = quiet
    ? { inhale: false, fullness: .55, time: timerText(remaining) }
    : breathAt(remaining);
  const running = stage === 'running';
  const active = running || stage === 'paused';

  useEffect(() => {
    if (deadline === null) return;
    if (quiet) setRitualActivity(deadline, true);
    else setRitualActivity(deadline);
    return () => setRitualActivity(null);
  }, [deadline, quiet]);

  useEffect(() => {
    if (deadline === null) return;
    function tick() {
      if (deadline === null || document.hidden) return;
      const ms = remainingAt(deadline, Date.now(), duration);
      setRemaining(ms);
      if (!ms) {
        setDeadline(null);
        setStage('complete');
      }
    }
    tick();
    const timer = window.setInterval(tick, quiet ? 1000 : animate ? 100 : 250);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, [deadline, animate, duration, quiet]);

  useEffect(() => {
    if (running && !quiet && !document.hidden) feel(inhale ? 'breathIn' : 'breathOut');
  }, [running, inhale, quiet]);

  useEffect(() => {
    if (stage === 'complete') feel('complete');
  }, [stage]);

  function light() {
    feel('light');
    setStage('ready');
  }
  function start() {
    setDeadline(Date.now() + remaining);
    setStage('running');
  }
  function meditate() {
    setQuiet(true);
    setRemaining(MEDITATION_MS);
    setDeadline(Date.now() + MEDITATION_MS);
    setStage('running');
  }
  function pause() {
    if (deadline === null) return;
    const ms = remainingAt(deadline, Date.now(), duration);
    setDeadline(null);
    setRemaining(ms);
    setStage(ms ? 'paused' : 'complete');
  }
  function stop(finished: boolean) {
    setDeadline(null);
    setQuiet(false);
    setRemaining(RITUAL_DURATION);
    setStage(finished ? 'complete' : 'unlit');
  }

  const instruction = {
    unlit: 'A moment by candlelight',
    ready: 'Your candle is lit',
    running: quiet ? 'Meditating' : inhale ? 'Breathe in' : 'Breathe out',
    paused: 'Paused',
    complete: 'Ritual complete',
  }[stage];

  return (
    <section className="guided-practice" aria-label="Candlelight practice" data-motion={animate && stage !== 'paused'}>
      {stage === 'unlit' ? <Wick light={light} /> : (
        <Candle lit={stage !== 'complete'} fullness={active && animate ? fullness : .55} />
      )}
      <div className="min-w-0">
        <h3 className="font-heading text-xl leading-tight" aria-live="polite" aria-atomic="true">{instruction}</h3>
        {stage === 'unlit' && (
          <>
            <p>Hold the candle to light it, or tap below.</p>
            <button type="button" className="ritual-action" onClick={light}>Light now</button>
          </>
        )}
        {stage === 'ready' && (
          <p>Breathe in for 4 seconds and out for 6 for one minute, or sit quietly for five.</p>
        )}
        {active && <p role="timer" aria-live="off" className="tabular-nums">{time} left</p>}
        {stage === 'complete' && (
          <>
            <p>{question}</p>
            <button type="button" className="ritual-action" onClick={() => stop(false)}>Done</button>
          </>
        )}
        {(active || stage === 'ready') && (
          <div className="flex flex-wrap items-center gap-x-3">
            <button type="button" className="ritual-action" onClick={running ? pause : start}>
              {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              {running ? 'Pause' : active ? 'Resume' : 'Start breathing'}
            </button>
            {stage === 'ready' && <button type="button" onClick={meditate}>Meditate · 5 min</button>}
            {active && <button type="button" onClick={() => stop(true)}>Finish</button>}
            <button type="button" onClick={() => stop(false)}>Cancel</button>
          </div>
        )}
      </div>
    </section>
  );
}
