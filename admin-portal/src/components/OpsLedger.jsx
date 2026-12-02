// Ledger strip shared by the staff sections. Same Classic strip as Overview:
// one row of counts, a warm mark only on a queue that needs a person, and
// the table underneath is the detail. Tiles never invent a number the page
// did not already load.
export function OpsLedger({ tiles = [], stale = false }) {
  if (!tiles.length) return null;
  return <div className="ops-ledger" data-stale={stale ? 'true' : 'false'}>
    {tiles.map((tile) => {
      const Tag = tile.onSelect ? 'button' : 'div';
      return <Tag
        key={tile.id || tile.label}
        className="ops-ledger-tile"
        type={tile.onSelect ? 'button' : undefined}
        data-problem={tile.problem ? 'true' : 'false'}
        aria-pressed={tile.onSelect ? Boolean(tile.pressed) : undefined}
        title={tile.hint || undefined}
        onClick={tile.onSelect}
      >
        <span>{tile.label}</span>
        <strong>{tile.value}</strong>
        {tile.baseline ? <small>{tile.baseline}</small> : null}
      </Tag>;
    })}
  </div>;
}
