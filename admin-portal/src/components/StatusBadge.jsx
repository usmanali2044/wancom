export function StatusBadge({ value }) {
  return <span className={`badge badge-${String(value).replace('_', '-')}`}>{String(value).replaceAll('_', ' ')}</span>;
}
