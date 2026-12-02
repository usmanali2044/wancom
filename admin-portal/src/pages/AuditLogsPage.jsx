import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { OpsLedger } from '../components/OpsLedger.jsx';
import { formatCount } from './opsModel.js';
export function AuditLogsPage()
{const query=useQuery({queryKey:['audit'],queryFn:async()=>(await api.get('/audit-logs')).data});return <><PageHeader eyebrow="Accountability" title="Audit logs" description="A permanent trail of staff actions across customer and access management."/>{query.data && <OpsLedger tiles={[{ id: 'shown', label: 'Entries', value: formatCount(query.data.items.length), baseline: query.data.total && query.data.total !== query.data.items.length ? `${formatCount(query.data.total)} stored` : 'loaded' }]}/>}{query.isLoading?<LoadingState/>:query.error?<ErrorState error={query.error}/>:<div className="table-wrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th></tr></thead><tbody>{query.data.items.map((x)=><tr key={x.id}><td>{new Date(x.createdAt).toLocaleString()}</td><td className="person"><strong>{x.actor?.name||'System'}</strong><small>{x.actor?.role?.replace('_',' ')}</small></td><td>{x.action.replaceAll('.',' ')}</td><td>{x.targetType} {x.targetId&&`#${x.targetId}`}</td></tr>)}</tbody></table></div>}</>}
