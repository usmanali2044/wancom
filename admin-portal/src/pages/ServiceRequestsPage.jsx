import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useAuthStore } from '../stores/authStore.js';
import { FilterBar } from '../components/FilterBar.jsx';
import { OpsLedger } from '../components/OpsLedger.jsx';
import { formatCount } from './opsModel.js';

export function ServiceRequestsPage() {
  const [status, setStatus] = useState('pending'); const [decisions, setDecisions] = useState({}); const queryClient = useQueryClient(); const me = useAuthStore((state) => state.staff);
  const [decisionError, setDecisionError] = useState('');
  const requests = useQuery({ queryKey: ['service-requests', status], queryFn: async () => (await api.get('/package-engine/requests', { params: { status } })).data, refetchInterval: 5000 });
  const packages = useQuery({ queryKey: ['package-engine', 'packages'], queryFn: async () => (await api.get('/package-engine/packages')).data });
  const discounts = useQuery({ queryKey: ['package-engine', 'discounts'], queryFn: async () => (await api.get('/package-engine/discounts')).data });
  if (requests.isLoading || packages.isLoading || discounts.isLoading) return <LoadingState/>;
  if (requests.error || packages.error || discounts.error) return <ErrorState error={requests.error || packages.error || discounts.error}/>;
  const choice = (request) => decisions[request.id] || { packageId: request.requestedPackageId || request.currentPackageId || '', discountId: '', staffNote: '' };
  const setChoice = (id, patch) => setDecisions({ ...decisions, [id]: { ...choice(requests.data.find((item) => item.id === id)), ...patch } });
  async function process(request, nextStatus) {
    const selected = choice(request);
    setDecisionError('');
    try {
      await api.patch(`/package-engine/requests/${request.id}`, { ...selected, packageId: selected.packageId || undefined, discountId: selected.discountId || undefined, status: nextStatus });
      queryClient.invalidateQueries({ queryKey: ['service-requests'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    } catch (error) {
      setDecisionError(error.response?.data?.message || 'Could not update the request.');
    }
  }

  function canSelectPackage(pkg, request) {
    return (pkg.isActive && !pkg.retiredAt) || (request.type === 'renewal' && request.customer.packageId === pkg.id);
  }
  const typeCount = (type) => requests.data.filter((request) => request.type === type).length;
  return <><PageHeader eyebrow="Customer requests" title="Upgrades, renewals and add-ons" description="Review customer requests and apply approved services. Managers see only their assigned locations."/>
    <OpsLedger tiles={[
      { id: 'queue', label: status[0].toUpperCase() + status.slice(1), value: formatCount(requests.data.length), baseline: 'in this queue', problem: status === 'pending' && requests.data.length > 0 },
      { id: 'plan', label: 'Plan changes', value: formatCount(typeCount('upgrade') + typeCount('downgrade')), baseline: 'in this queue' },
      { id: 'renewal', label: 'Renewals', value: formatCount(typeCount('renewal')), baseline: 'in this queue' },
      { id: 'addon', label: 'Add-ons', value: formatCount(typeCount('addon')), baseline: 'in this queue' },
    ]}/>
    <section className="ops-board">
    <FilterBar groups={[
      { label: 'Decision', value: status, onChange: setStatus, options: [{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }] },
    ]}/>
    {decisionError && <p className="form-error" role="alert">{decisionError}</p>}
    <div className="table-wrap"><table><thead><tr><th>Customer details</th><th>Request</th><th>Current → requested</th><th>Charge preview</th><th>Assign package</th><th>Discount</th><th>Decision</th></tr></thead><tbody>{requests.data.map((request)=>{const selected=choice(request);const selectedPackage=packages.data.find((p)=>p.id===Number(selected.packageId));const availableDiscounts=discounts.data.filter((d)=>d.packageId===Number(selected.packageId)&&d.isActive);const selectedDiscount=availableDiscounts.find((d)=>d.id===Number(selected.discountId));const base=Number(request.type==='addon'?request.addonType?.pricePkr:selectedPackage?.pricePkr||0);const discountAmount=selectedDiscount?(selectedDiscount.type==='percentage'?base*Number(selectedDiscount.value)/100:Number(selectedDiscount.value)):0;const estimate=Math.max(0,base-discountAmount);return <tr key={request.id}><td className="person"><Link to={`/customers/${request.customer.id}`}><strong>{request.customer.fullName}</strong></Link><small>{request.customer.city} · @{request.customer.username}</small><small>{request.customer.phone||'No phone'} · {request.customer.cnic||'No CNIC'}</small><Link className="inline-link" to={`/customers/${request.customer.id}`}>View full account</Link></td><td><StatusBadge value={request.type}/><small className="block muted">{new Date(request.requestedAt).toLocaleString()}</small></td><td><span>{request.currentPackage?.name||'None'}</span><strong className="block">→ {request.requestedPackage?.name||request.addonType?.name||request.currentPackage?.name||'—'}</strong></td><td><strong>Rs {estimate}/month</strong><small className="block muted">Installation Rs 0 · existing subscriber</small></td><td>{request.type==='addon'?'—':<select className="compact" disabled={status!=='pending'} value={selected.packageId} onChange={(e)=>setChoice(request.id,{packageId:Number(e.target.value),discountId:''})}>{selectedPackage && !canSelectPackage(selectedPackage, request) ? <option value={selectedPackage.id} disabled>{selectedPackage.name} (unavailable)</option> : null}{packages.data.filter((pkg) => canSelectPackage(pkg, request)).map((pkg) => <option key={pkg.id} value={pkg.id}>{pkg.name}{pkg.retiredAt ? ' (renewal only)' : ''}</option>)}</select>}</td><td>{request.type==='addon'||me.role==='manager'?'—':<select className="compact" disabled={status!=='pending'} value={selected.discountId} onChange={(e)=>setChoice(request.id,{discountId:Number(e.target.value)||''})}><option value="">No discount</option>{availableDiscounts.map((d)=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}</td><td>{status==='pending'?<div style={{display:'flex',gap:6}}><button className="primary" disabled={request.type !== 'addon' && (!selectedPackage || !canSelectPackage(selectedPackage, request))} onClick={()=>process(request,'approved')}>Approve</button><button className="ghost" onClick={()=>process(request,'rejected')}>Reject</button></div>:<StatusBadge value={request.status}/>}</td></tr>})}</tbody></table>{!requests.data.length&&<div className="table-footer">No {status} requests.</div>}</div>
    </section>
  </>;
}
