import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { OpsLedger } from '../components/OpsLedger.jsx';
import { formatCount } from './opsModel.js';

export function SystemConfigPage() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['system-config'], queryFn: async () => (await api.get('/system-configs')).data });
  const save = useMutation({ mutationFn: ({ key, value }) => api.patch(`/system-configs/${key}`, { value }), onSuccess: () => client.invalidateQueries({ queryKey: ['system-config'] }) });
  if (query.isLoading) return <LoadingState/>; if (query.error) return <ErrorState error={query.error}/>;
  const grouped = Object.groupBy ? Object.groupBy(query.data, (x) => x.category) : query.data.reduce((a, x) => ({ ...a, [x.category]: [...(a[x.category] || []), x] }), {});
  const categories = Object.keys(grouped);
  return <><PageHeader eyebrow="Super Admin" title="System configuration" description="Billing rules, automatic suspension, reminders, RADIUS integration and notification switches."/>
    <OpsLedger tiles={[
      { id: 'settings', label: 'Settings', value: formatCount(query.data.length) },
      { id: 'groups', label: 'Groups', value: formatCount(categories.length) },
      ...categories.slice(0, 4).map((category) => ({ id: category, label: category.replaceAll('_', ' '), value: formatCount(grouped[category].length) })),
    ]}/>
    <div className="stack">{Object.entries(grouped).map(([category, items]) => <section className="panel" key={category}><span className="eyebrow">{category}</span><h2>{category.replaceAll('_',' ')} settings</h2><div className="form-grid">{items.map((item) => <ConfigField key={item.key} item={item} onSave={(value) => save.mutate({ key: item.key, value })}/>)}</div></section>)}</div>
    {save.error && <div className="form-error">{save.error.response?.data?.message || save.error.message}</div>}
  </>;
}
function ConfigField({ item, onSave }) { let value = item.value; return <label>{item.label || item.key}<span style={{display:'flex', gap:8}}>{item.valueType === 'boolean' ? <select defaultValue={value} onChange={(e) => { value = e.target.value; }}><option value="true">Enabled</option><option value="false">Disabled</option></select> : <input defaultValue={item.isSensitive ? '' : value} type={item.isSensitive ? 'password' : item.valueType === 'number' ? 'number' : 'text'} placeholder={item.isSensitive ? 'Enter new value' : ''} onChange={(e) => { value = e.target.value; }}/>}<button type="button" className="ghost" onClick={() => onSave(value)}>Save</button></span><small className="muted">{item.description}</small></label>; }
