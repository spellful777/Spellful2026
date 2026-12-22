import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Helmet } from '@dr.pogodin/react-helmet';
import {
  ChevronLeft, CloudRain, Flame, MoonStar, Pause, Play, Sparkles, Vibrate,
  Volume2, VolumeX, type LucideIcon,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { requestMotionPermission } from '@/lib/ritual-motion';
import {
  feel, getSensory, pauseAmbience, playAmbience, updateSensory,
  useAmbiencePlaying, useSensory, useSystemReducedMotion,
} from '@/lib/sensory';

const scenes = [
  ['off', 'Off', VolumeX], ['rain', 'Rain', CloudRain],
  ['fire', 'Fireplace', Flame], ['night', 'Night', MoonStar],
] as const;

function Toggle({ id, label, hint, checked, disabled, onChange }: {
  id: string; label: string; hint: string; checked: boolean; disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-4 px-4 py-3.5">
      <div className="flex-1">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium">{label}</label>
        <p id={id + '-hint'} className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} aria-describedby={id + '-hint'} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function Heading({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <h2 className="mb-2 mt-6 flex items-center gap-2 font-serif text-lg font-semibold">
      <Icon aria-hidden="true" className="h-4 w-4 text-primary" />{children}
    </h2>
  );
}

const panel = 'rounded-2xl border border-border bg-card divide-y divide-border';
const option = 'flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-transparent px-1 py-2 text-xs font-medium hover:bg-muted focus-visible:outline focus-visible:outline-primary aria-pressed:border-primary/60 aria-pressed:bg-primary/10 aria-pressed:text-primary disabled:opacity-50';

export default function SensorySettings({ children }: { children?: ReactNode }) {
  const settings = useSensory();
  const systemReduced = useSystemReducedMotion();
  const playing = useAmbiencePlaying();
  const [motionNote, setMotionNote] = useState('');
  const [audioNote, setAudioNote] = useState('');
  const [requesting, setRequesting] = useState(false);

  async function enableMotion(enabled: boolean) {
    setMotionNote('');
    if (!enabled) return updateSensory({ motion: false });
    setRequesting(true);
    const result = await requestMotionPermission();
    setRequesting(false);
    if (result === 'granted' && !getSensory().reduced) updateSensory({ motion: true });
    else if (result === 'denied') setMotionNote('Motion access was denied. You can still tap to shuffle or cast.');
    else if (result === 'unavailable') setMotionNote('Motion sensing is unavailable here. Tap to shuffle or cast instead.');
  }

  async function toggleScene() {
    setAudioNote('');
    if (playing) return pauseAmbience();
    if (!await playAmbience()) setAudioNote('Audio couldn’t start. Check sound permissions and try again.');
  }

  return (
    <>
      <Helmet>
        <title>Sensory settings — Spellful</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <main className="container mx-auto max-w-lg px-4 pb-28 pt-4 text-foreground">
        <Link to="/account" className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" /> My Account
        </Link>
        <h1 className="mb-1 font-serif text-2xl font-semibold">Sensory settings</h1>
        <p className="text-sm text-muted-foreground">Choose how Spellful feels and sounds on this device.</p>

        <Heading icon={Vibrate}>Touch</Heading>
        <div className={panel}>
          <Toggle id="haptic" label="Haptic feedback" hint="Feel a soft tap on supported devices."
            checked={settings.haptics} onChange={haptics => {
              updateSensory({ haptics });
              if (haptics) feel('select');
            }} />
          <div className="p-3">
            <fieldset disabled={!settings.haptics}>
              <legend className="mb-1 px-1 text-xs font-medium text-muted-foreground">Haptic intensity</legend>
              <div className="flex gap-1">
                {(['light', 'medium', 'strong'] as const).map(intensity => (
                  <button key={intensity} type="button" className={option + ' capitalize'}
                    aria-pressed={settings.intensity === intensity}
                    onClick={() => { updateSensory({ intensity }); feel('select'); }}>
                    {intensity}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </div>

        <Heading icon={Volume2}>Sound</Heading>
        <div className={panel}>
          <Toggle id="cue-sound" label="Sound effects" hint="Hear cards shuffle, pages turn and a chime on reveal."
            checked={settings.sound} onChange={sound => {
              updateSensory({ sound });
              if (sound) feel('reveal');
            }} />
          <div className="p-3">
            <fieldset>
              <legend className="px-1 text-sm font-medium">Ambient sounds</legend>
              <p className="mb-3 mt-1 px-1 text-xs leading-relaxed text-muted-foreground">
                Choose a scene and press Play. Leaving the app pauses it.
              </p>
              <div className="grid grid-cols-4 gap-1">
                {scenes.map(([ambience, label, Icon]) => (
                  <button key={ambience} type="button" aria-pressed={settings.ambience === ambience}
                    className={option} onClick={() => { setAudioNote(''); updateSensory({ ambience }); }}>
                    <Icon className="h-5 w-5" aria-hidden="true" />{label}
                  </button>
                ))}
              </div>
            </fieldset>
            {settings.ambience !== 'off' && (
              <button type="button" onClick={toggleScene}
                className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-medium text-primary-foreground">
                {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                {playing ? 'Pause' : 'Play'} {scenes.find(([id]) => id === settings.ambience)?.[1]}
              </button>
            )}
            {audioNote && <p className="mt-2 text-xs" role="status">{audioNote}</p>}
          </div>
        </div>

        <Heading icon={Sparkles}>Motion</Heading>
        <div className={panel}>
          <Toggle id="sensory-reduce" label="Reduce motion" checked={settings.reduced}
            hint={systemReduced ? 'Your device has Reduce Motion on. It takes priority here.' : 'Pause animations and motion gestures. This also updates Accessibility.'}
            disabled={systemReduced} onChange={reduced => updateSensory({ reduced })} />
          <Toggle id="magical-animations" label="Magical animations" hint="Show glows and movement during readings."
            checked={settings.animations} disabled={settings.reduced} onChange={animations => updateSensory({ animations })} />
          <Toggle id="motion-interactions" label="Motion interactions" hint="Shake your device to shuffle cards or cast runes."
            checked={settings.motion} disabled={settings.reduced || requesting} onChange={enableMotion} />
          {motionNote && <p className="px-4 py-3 text-xs" role="status">{motionNote}</p>}
        </div>
        {children}
      </main>
    </>
  );
}
