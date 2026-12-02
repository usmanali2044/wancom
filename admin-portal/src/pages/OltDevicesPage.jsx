import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { OpsLedger } from '../components/OpsLedger.jsx';
import { formatCount } from './opsModel.js';

export function OltDevicesPage() {
  const client = useQueryClient(); const [show, setShow] = useState(false); const [form, setForm] = useState({ name:'', brand:'', model:'', ipAddress:'', city:'Islamabad', locationName:'', maxOnuCount:64 });
  const query = useQuery({ queryKey:['olts'], queryFn: async () => (await api.get('/noc/olt-devices')).data });
  const create = useMutation({ mutationFn: () => api.post('/noc/olt-devices', { ...form, maxOnuCount:Number(form.maxOnuCount) }), onSuccess:() => { client.invalidateQueries({queryKey:['olts']}); setShow(false); } });
  if(query.isLoading) return <LoadingState/>; if(query.error) return <ErrorState error={query.error}/>;
  const devices = query.data || [];
  const used = devices.reduce((sum, device) => sum + Number(device.currentOnuCount || 0), 0);
  const capacity = devices.reduce((sum, device) => sum + Number(device.maxOnuCount || 0), 0);
  const full = devices.filter((device) => device.maxOnuCount > 0 && device.currentOnuCount / device.maxOnuCount >= 0.9).length;
  const down = devices.filter((device) => ['down', 'offline', 'unreachable'].includes(device.status)).length;
  return <><PageHeader eyebrow="Network operations" title="OLT devices" description="Track access-network capacity, device status and assigned locations." actions={<button className="primary" onClick={() => setShow(true)}>Add OLT</button>}/>
    {query.data && <OpsLedger tiles={[
      { id: 'devices', label: 'Devices', value: formatCount(devices.length) },
      { id: 'onu', label: 'ONUs', value: formatCount(used), baseline: capacity ? `${formatCount(capacity)} ports` : '—' },
      { id: 'full', label: 'Near capacity', value: formatCount(full), problem: full > 0, hint: 'Device at 90% or more of its ONU ports' },
      { id: 'down', label: 'Down', value: formatCount(down), problem: down > 0, hint: 'Status is down, offline, or unreachable' },
    ]}/>}
    <div className="table-wrap"><table><thead><tr><th>Name</th><th>Brand / model</th><th>IP address</th><th>Location</th><th>ONU capacity</th><th>Status</th><th>Last seen</th></tr></thead><tbody>{query.data.map((o) => <tr key={o.id}><td>{o.name}</td><td>{o.brand} {o.model || ''}</td><td>{o.ipAddress}</td><td>{o.locationName || o.city || '—'}</td><td>{o.currentOnuCount} / {o.maxOnuCount}</td><td><StatusBadge value={o.status}/></td><td>{o.lastSeenAt ? new Date(o.lastSeenAt).toLocaleString() : '—'}</td></tr>)}</tbody></table></div>
  {show && <div className="modal-backdrop"><form className="modal" onSubmit={(e)=>{e.preventDefault();create.mutate();}}><div className="panel-heading"><h2>Add OLT device</h2><button type="button" className="ghost" onClick={()=>setShow(false)}>Close</button></div><div className="form-grid">{[['name','Name'],['brand','Brand'],['model','Model'],['ipAddress','IP address'],['locationName','Location']].map(([key,label])=><label key={key}>{label}<input required={['name','brand','ipAddress'].includes(key)} value={form[key]} onChange={(e)=>setForm({...form,[key]:e.target.value})}/></label>)}<label>City<select value={form.city} onChange={(e)=>setForm({...form,city:e.target.value})}>{['Islamabad','Karachi','Rawalpindi'].map(x=><option key={x}>{x}</option>)}</select></label><label>Maximum ONU<input type="number" min="1" value={form.maxOnuCount} onChange={(e)=>setForm({...form,maxOnuCount:e.target.value})}/></label></div>{create.error&&<div className="form-error">{create.error.response?.data?.message||create.error.message}</div>}<button className="primary wide">Create OLT</button></form></div>}</>;
}
