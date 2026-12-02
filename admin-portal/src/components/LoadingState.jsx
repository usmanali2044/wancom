export function LoadingState({ label = 'Loading data' }) { return <div className="state-card"><span className="spinner" />{label}…</div>; }
export function ErrorState({ error }) { return <div className="state-card error">{error?.response?.data?.message || error?.message || 'Something went wrong'}</div>; }
