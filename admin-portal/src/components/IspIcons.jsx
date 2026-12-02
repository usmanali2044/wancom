import { Building2, Headset, Network, Router } from 'lucide-react';

const icons = { office: Building2, support: Headset, network: Network, router: Router };

export function IspIcon({ name, size = 24 }) {
  const Icon = icons[name];
  return <Icon size={size} aria-hidden="true"/>;
}
