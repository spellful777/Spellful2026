import { Link, useLocation } from 'react-router';
import { bridgePrimary, bridgeSecondary } from './ToolBridge';

/** Shown inside the normal page frame when a page fails, so the menus keep working. */
export default function PageError() {
  const { pathname } = useLocation();
  return <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
    <h1 className="font-heading text-3xl text-foreground">This page didn’t load</h1>
    <p role="alert" className="text-muted-foreground">Nothing you saved is lost. Try loading it again.</p>
    <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4">
      <button type="button" className={bridgePrimary} onClick={() => window.location.reload()}>Try again</button>
      {pathname !== '/' && <Link className={bridgeSecondary} to="/" reloadDocument>Go to Home</Link>}
    </div>
  </main>;
}
