import type { ComponentProps, ReactNode, Ref } from 'react';
import HomeSocialMenu from './HomeSocialMenu';

type Props = {
  viewer?: string;
  username?: string | null;
  image?: string | null;
  children: ReactNode;
  mainRef?: Ref<HTMLElement>;
  thread?: boolean;
} & Pick<ComponentProps<'main'>, 'className'> & {
  'data-keyboard'?: boolean;
  'data-feed-pages'?: number;
};

export default function CommunityShell({ viewer, username, image, mainRef, children, thread = false, className = '', ...attributes }: Props) {
  return <main {...attributes} ref={mainRef} className={'home-feed community-social mx-auto min-h-screen w-full max-w-2xl space-y-2 px-3 pt-2 ' + className}>
    <HomeSocialMenu community compactHeader={thread} hideCommunityHeading={thread} visitor={!viewer} username={username} memberId={viewer} image={image} />
    {children}
  </main>;
}
