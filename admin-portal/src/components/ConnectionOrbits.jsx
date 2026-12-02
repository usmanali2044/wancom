import { Antenna, Radio, Router, Wifi } from 'lucide-react';

// Live arcs beside the application card. The badges travel with the rings
// and counter-rotate so the marks stay upright.
function OrbitBadge({ angle, radius, tone, children }) {
  return <span className="connection-orbit-arm" style={{ '--angle': `${angle}deg`, '--radius': `${radius}px` }}>
    <span className={tone ? `connection-orbit-badge is-${tone}` : 'connection-orbit-badge'}>
      <span className="connection-orbit-badge-level">{children}</span>
    </span>
  </span>;
}

function Arcs() {
  return <svg className="connection-orbit-arcs" viewBox="0 0 400 400" fill="none">
    <circle cx="200" cy="200" r="148" stroke="#12634e" strokeOpacity="0.28" strokeWidth="1.35"/>
    <circle cx="200" cy="200" r="188" stroke="#6aa88f" strokeWidth="1.7" strokeLinecap="round" strokeDasharray="84 1100"/>
    <circle cx="200" cy="200" r="188" stroke="#6aa88f" strokeWidth="1.7" strokeLinecap="round" strokeDasharray="34 1150" strokeDashoffset="-340"/>
    <circle cx="200" cy="200" r="236" stroke="#b08958" strokeWidth="1.55" strokeLinecap="round" strokeDasharray="150 1340"/>
    <circle cx="200" cy="200" r="286" stroke="#12634e" strokeOpacity="0.45" strokeWidth="1.35" strokeLinecap="round" strokeDasharray="96 1700"/>
  </svg>;
}

export function ConnectionOrbits() {
  return <div className="connection-orbit" aria-hidden="true">
    <div className="connection-orbit-side connection-orbit-left">
      <svg className="connection-orbit-disc" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="100" fill="#12634e"/>
      </svg>
      <Arcs/>
      <div className="connection-orbit-spin">
        <OrbitBadge angle={-16} radius={176}><Wifi size={22} strokeWidth={2.1}/></OrbitBadge>
        <OrbitBadge angle={38} radius={228} tone="sand"><Router size={21} strokeWidth={2.1}/></OrbitBadge>
      </div>
    </div>
    <div className="connection-orbit-side connection-orbit-right">
      <svg className="connection-orbit-disc connection-orbit-disc-sand" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="100" fill="#e4d3b4"/>
      </svg>
      <Arcs/>
      <div className="connection-orbit-spin">
        <OrbitBadge angle={196} radius={168}><Antenna size={22} strokeWidth={2.1}/></OrbitBadge>
        <OrbitBadge angle={152} radius={230} tone="sand"><Radio size={21} strokeWidth={2.1}/></OrbitBadge>
      </div>
    </div>
  </div>;
}
