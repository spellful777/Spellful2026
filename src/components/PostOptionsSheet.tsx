import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown, Globe2, LockKeyhole, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';

type Audience = 'public' | 'coven';

export default function PostOptionsSheet({ audience, onChange, visibleLabel, restrictedProfile, disabled, children }: {
  audience: Audience;
  onChange: (audience: Audience) => void;
  visibleLabel?: string;
  restrictedProfile?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  const publicPost = audience === 'public';
  const Icon = publicPost ? (restrictedProfile ? LockKeyhole : Globe2) : UsersRound;
  return <Dialog.Root>
    <Dialog.Trigger asChild>
      <button type="button" className="audience-chip" disabled={disabled} aria-label={'Post options, ' + (visibleLabel || (publicPost ? 'Public feed' : 'My Coven'))}>
        <Icon size={15} aria-hidden="true"/><span>{visibleLabel || (publicPost ? 'Public feed' : 'My Coven')}</span><ChevronDown size={13} aria-hidden="true"/>
      </button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="post-options-shade"/>
      <Dialog.Content className="post-options-sheet">
        <header><Dialog.Title>Post options</Dialog.Title><Dialog.Close asChild><button type="button">Done</button></Dialog.Close></header>
        <Dialog.Description>Who can see this post?</Dialog.Description>
        <div className="audience-choices">
          {(['public', 'coven'] as const).map(value => {
            const isPublic = value === 'public';
            const ChoiceIcon = isPublic ? (restrictedProfile ? LockKeyhole : Globe2) : UsersRound;
            return <button key={value} type="button" aria-pressed={audience === value} onClick={() => onChange(value)}>
              <ChoiceIcon size={20}/><span><strong>{isPublic ? 'Public' : 'My Coven'}</strong>
              <small>{isPublic ? (restrictedProfile ? 'Visibility is limited by your profile settings' : 'Everyone in the public feed') : 'Only you and your confirmed Coven friends'}</small></span>
              {audience === value && <Check size={19} aria-hidden="true"/>}
            </button>;
          })}
        </div>
        <div className="options-secondary">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
