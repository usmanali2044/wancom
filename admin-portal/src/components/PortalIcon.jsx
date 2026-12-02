import { portalIconPaths } from './portalIcons.js';

export function PortalIcon({ name, size = 20 }) {
  return <svg className="portal-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path fill="currentColor" d={portalIconPaths[name]}/>
  </svg>;
}
