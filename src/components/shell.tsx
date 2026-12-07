'use client';

import {usePathname} from 'next/navigation';
import {isReadingPage, useTheme} from './theme-provider';
import {WorkspaceFooter, WorkspaceHeader} from './workspace-navigation';

export function Shell({children}: {children: React.ReactNode}) {
  const pathname = usePathname();
  const {palette} = useTheme();
  const atlas = pathname === '/atlas';
  const pitch = pathname === '/pitch';
  const home = pathname === '/';
  const surface = pitch ? 'pitch-site' : isReadingPage(pathname) ? 'vi-site vi-dark' : atlas ? 'atlas-workspace' : 'app-shell';
  return <div className="workspace-backdrop">
    <div className={'workspace-frame ' + surface + (home ? ' landing-site' : '')} data-vi-version="1.5.34" data-vi-palette={palette.name}>
      {!pitch && <WorkspaceHeader/>}
      <main id="main-content" className={pitch ? 'pitch-main' : home ? 'main-frame public-home' : 'main-frame'}>{children}</main>
      {!atlas && !pitch && <WorkspaceFooter/>}
    </div>
  </div>;
}
