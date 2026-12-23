import { Link } from 'react-router';
import { grimoire } from 'virtual:content';
import { useEffect,useState } from 'react';
import { Star,Sparkles,Moon,Leaf,Gem,FlameKindling,ScrollText,CloudMoon,NotebookPen,Eclipse } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
export interface GrimoireEntry {
  id: number;
  userId: string;
  type: string;
  title: string;
  content: string;
  notes: string;
  tags: string;
  category: string;
  isFavorite: boolean;
  moonPhase: string;
  entryDate: string;
  createdAt: string;
  updatedAt: string;
}

export const ENTRY_TYPES = [
  { value: 'spell', label: 'Spell', icon: Sparkles, colorVar: '--primary' },
  { value: 'herb', label: 'Herb', icon: Leaf, colorVar: '--grimoire-herb' },
  { value: 'crystal', label: 'Crystal', icon: Gem, colorVar: '--accent' },
  { value: 'ritual', label: 'Ritual', icon: FlameKindling, colorVar: '--grimoire-ritual' },
  { value: 'tarot', label: 'Tarot', icon: ScrollText, colorVar: '--grimoire-tarot' },
  { value: 'rune', label: 'Rune', icon: Moon, colorVar: '--accent' },
  { value: 'numerology', label: 'Numerology', icon: Sparkles, colorVar: '--primary' },
  { value: 'dream', label: 'Dream', icon: CloudMoon, colorVar: '--grimoire-dream' },
  { value: 'shadow-work', label: 'Shadow Work', icon: Eclipse, colorVar: '--primary' },
  { value: 'journal', label: 'Journal', icon: NotebookPen, colorVar: '--muted-foreground' },
] as const;

function typeColor(colorVar: string) {
  return `hsl(var(${colorVar}))`;
}

interface EntryFormProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: Partial<GrimoireEntry>) => Promise<void>;
  initial?: GrimoireEntry | null;
}

export function EntryFormDialog({ open, onClose, onSave, initial }: EntryFormProps) {
  const [type, setType] = useState(initial?.type ?? 'journal');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [tags, setTags] = useState(initial?.tags ?? '');
  const [moonPhase, setMoonPhase] = useState(initial?.moonPhase ?? '');
  const [isFavorite, setIsFavorite] = useState(initial?.isFavorite ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setType(initial?.type ?? 'journal');
      setTitle(initial?.title ?? '');
      setContent(initial?.content ?? '');
      setNotes(initial?.notes ?? '');
      setTags(initial?.tags ?? '');
      setMoonPhase(initial?.moonPhase ?? '');
      setIsFavorite(initial?.isFavorite ?? false);
      setError('');
    }
  }, [open, initial]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (initial?.type === 'dream') {
      setError('Open Dream Journal to edit this entry.');
      return;
    }
    if (!title.trim() || !content.trim()) {
      setError(grimoire.form.errorRequired);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({ type, title: title.trim(), content: content.trim(), notes, tags, moonPhase, isFavorite });
      onClose();
    } catch {
      setError(grimoire.form.errorSave);
    } finally {
      setSaving(false);
    }
  }

  const isEditing = !!initial;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent
        className="max-w-lg max-h-[90vh] overflow-y-auto"
        style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
      >
        <DialogHeader>
          <DialogTitle style={{ fontFamily: 'var(--font-heading)', color: 'hsl(var(--foreground))', fontSize: '1.4rem' }}>
            {isEditing ? grimoire.form.editTitle : grimoire.form.newTitle}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-2">
          {/* Type selector */}
          <div className="flex flex-col gap-1.5">
            <Label style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>{grimoire.form.typeLabel}</Label>
            <div className="grid grid-cols-4 gap-2">
              {(!isEditing || initial?.type === 'dream') && (
                <Link to="/dream-journal" className="self-center text-center text-xs underline" onClick={onClose}>Encrypted dream</Link>
              )}
              {ENTRY_TYPES.filter(t => t.value !== 'dream').map((t) => {
                const TIcon = t.icon;
                const active = type === t.value;
                const tColor = typeColor(t.colorVar);
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setType(t.value)}
                    className="flex flex-col items-center gap-1 p-2 rounded-lg text-xs transition-all"
                    style={{
                      background: active ? `hsl(var(${t.colorVar}) / 0.13)` : 'hsl(var(--muted))',
                      border: `1px solid ${active ? tColor : 'hsl(var(--border))'}`,
                      color: active ? tColor : 'hsl(var(--muted-foreground))',
                      fontFamily: 'var(--font-sans)',
                    }}
                  >
                    <TIcon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="entry-title" style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>{grimoire.form.titleLabel}</Label>
            <Input
              id="entry-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Name your entry..."
              required
              style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--foreground))' }}
            />
          </div>

          {/* Content */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="entry-content" style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>{grimoire.form.contentLabel}</Label>
            <Textarea
              id="entry-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your entry here..."
              rows={5}
              required
              style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--foreground))' }}
            />
          </div>

          {/* Notes */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="entry-notes" style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>
              {grimoire.form.notesLabel} <span style={{ color: 'hsl(var(--muted-foreground))' }}>{grimoire.form.notesOptional}</span>
            </Label>
            <Textarea
              id="entry-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Private observations, results, reflections..."
              rows={2}
              style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--foreground))' }}
            />
          </div>

          {/* Tags */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="entry-tags" style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>
              {grimoire.form.tagsLabel} <span style={{ color: 'hsl(var(--muted-foreground))' }}>{grimoire.form.tagsOptional}</span>
            </Label>
            <Input
              id="entry-tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="protection, love, moon magic..."
              style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--foreground))' }}
            />
          </div>

          {/* Moon Phase */}
          <div className="flex flex-col gap-1.5">
            <Label style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)' }}>{grimoire.form.moonPhaseLabel}</Label>
            <Select value={moonPhase} onValueChange={setMoonPhase}>
              <SelectTrigger style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))', color: 'hsl(var(--foreground))' }}>
                <SelectValue placeholder="Select moon phase..." />
              </SelectTrigger>
              <SelectContent style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}>
                <SelectItem value="New Moon" style={{ color: 'hsl(var(--foreground))' }}>New Moon</SelectItem>
                <SelectItem value="Waxing Crescent" style={{ color: 'hsl(var(--foreground))' }}>Waxing Crescent</SelectItem>
                <SelectItem value="First Quarter" style={{ color: 'hsl(var(--foreground))' }}>First Quarter</SelectItem>
                <SelectItem value="Waxing Gibbous" style={{ color: 'hsl(var(--foreground))' }}>Waxing Gibbous</SelectItem>
                <SelectItem value="Full Moon" style={{ color: 'hsl(var(--foreground))' }}>Full Moon</SelectItem>
                <SelectItem value="Waning Gibbous" style={{ color: 'hsl(var(--foreground))' }}>Waning Gibbous</SelectItem>
                <SelectItem value="Last Quarter" style={{ color: 'hsl(var(--foreground))' }}>Last Quarter</SelectItem>
                <SelectItem value="Waning Crescent" style={{ color: 'hsl(var(--foreground))' }}>Waning Crescent</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Favorite toggle */}
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <button
              type="button"
              aria-pressed={isFavorite}
              onClick={() => setIsFavorite(!isFavorite)}
              className="p-1 rounded transition-colors"
              style={{ color: isFavorite ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))' }}
            >
              <Star className="w-5 h-5" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            <span style={{ color: 'hsl(var(--foreground))', fontFamily: 'var(--font-sans)', fontSize: '0.9rem' }}>
              {grimoire.form.favoriteLabel}
            </span>
          </label>

          {error && (
            <p className="text-sm" style={{ color: 'hsl(var(--destructive))', fontFamily: 'var(--font-sans)' }}>
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="flex-1"
              style={{ borderColor: 'hsl(var(--border))', color: 'hsl(var(--foreground))' }}
            >
              {grimoire.form.cancelButton}
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="flex-1"
              style={{ background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))' }}
            >
              {saving ? grimoire.form.savingText : isEditing ? grimoire.form.saveButton : grimoire.form.addButton}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
