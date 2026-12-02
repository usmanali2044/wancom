import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Building2, Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useAuthStore } from '../stores/authStore.js';
import { isDealerRole } from '../lib/access.js';

const blank = { code: '', businessName: '', ownerName: '', phone: '', email: '', city: 'Islamabad', commissionType: 'percentage', commissionValue: 0, creditLimit: 0, dueDateDay: 10 };
export function DealersPage() {
  const role = useAuthStore((s) => s.staff?.role);
  const dealerId = useAuthStore((s) => s.staff?.dealerId);
  const client = useQueryClient();
  const [show, setShow] = useState(false);
  const [form, setForm] = useState(blank);
  const dealers = useQuery({
    queryKey: ['dealers'],
    queryFn: async () => (await api.get('/dealers')).data,
    enabled: !isDealerRole(role),
  });
  const create = useMutation({ mutationFn: () => api.post('/dealers', { ...form, commissionValue: Number(form.commissionValue), creditLimit: Number(form.creditLimit), dueDateDay: Number(form.dueDateDay) }), onSuccess: () => { client.invalidateQueries({ queryKey: ['dealers'] }); setShow(false); setForm(blank); } });
  // Dealer portal users should never browse the multi-dealer directory.
  if (isDealerRole(role) && dealerId) return <Navigate to={`/dealers/${dealerId}`} replace />;
  if (dealers.isLoading) return <LoadingState/>;
  if (dealers.error) return <ErrorState error={dealers.error}/>;
  const canManage = ['super_admin', 'admin'].includes(role);
  return <>
    <PageHeader eyebrow="Dealer management" title="Dealers" description="Dealer accounts, branches, assigned areas, balances and ISP settlement status." actions={canManage ? <button className="primary" onClick={() => setShow(true)}><Plus size={17}/>Add dealer</button> : null}/>
    <div className="metric-grid">
      <article className="metric teal"><div><span>Total dealers</span><strong>{dealers.data.length}</strong></div><Building2/></article>
      <article className="metric green"><div><span>Active</span><strong>{dealers.data.filter((d) => d.status === 'active').length}</strong></div></article>
      <article className="metric amber"><div><span>Outstanding</span><strong>Rs {dealers.data.reduce((n, d) => n + Number(d.outstandingDues || 0), 0).toLocaleString()}</strong></div></article>
    </div>
    <div className="table-wrap"><table><thead><tr><th>Dealer</th><th>Owner</th><th>City</th><th>Branches / areas</th><th>Wallet</th><th>Outstanding</th><th>Status</th></tr></thead><tbody>
      {dealers.data.map((d) => <tr key={d.id}><td className="person"><Link to={`/dealers/${d.id}`}><strong>{d.businessName}</strong></Link><small>{d.code}</small></td><td>{d.ownerName}<small className="block">{d.phone}</small></td><td>{d.city}</td><td>{d.branches.length} / {d.areas.length}</td><td>Rs {Number(d.walletBalance).toLocaleString()}</td><td>Rs {Number(d.outstandingDues).toLocaleString()}</td><td><StatusBadge value={d.status}/></td></tr>)}
    </tbody></table>{!dealers.data.length && <div className="table-footer">No dealers created yet.</div>}</div>
    {show && <div className="modal-backdrop"><form className="modal" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}><div className="panel-heading"><div><span className="eyebrow">Dealer account</span><h2>New dealer</h2></div><button type="button" className="ghost" onClick={() => setShow(false)}>Close</button></div><div className="form-grid">
      <label>Dealer code<input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })}/></label><label>Business name<input required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })}/></label>
      <label>Owner name<input required value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })}/></label><label>Phone<input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></label>
      <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></label><label>City<select value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}>{['Islamabad','Karachi','Rawalpindi'].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label>Commission type<select value={form.commissionType} onChange={(e) => setForm({ ...form, commissionType: e.target.value })}><option value="percentage">Percentage</option><option value="flat">Flat</option></select></label><label>Commission value<input type="number" min="0" value={form.commissionValue} onChange={(e) => setForm({ ...form, commissionValue: e.target.value })}/></label>
      <label>Credit limit<input type="number" min="0" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}/></label><label>Monthly due day<input type="number" min="1" max="28" value={form.dueDateDay} onChange={(e) => setForm({ ...form, dueDateDay: e.target.value })}/></label>
    </div>{create.error && <div className="form-error">{create.error.response?.data?.message || create.error.message}</div>}<button className="primary wide" disabled={create.isPending}>Create dealer</button></form></div>}
  </>;
}
