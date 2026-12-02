import { Link } from 'react-router-dom';
import { useConnectionOptions } from '../lib/publicConnections.js';

export function ConnectionCoverageNotice() {
  const { data } = useConnectionOptions();
  if (!data || data.areas.length > 0) return null;

  return <aside className="panel coverage-setup-notice" aria-label="Online application coverage">
    <div>
      <h2>Set up coverage to open online applications</h2>
      <p>Open a location and save an area with a map pin and radius.</p>
    </div>
    <Link className="ghost" to="/locations">Open Locations</Link>
  </aside>;
}
