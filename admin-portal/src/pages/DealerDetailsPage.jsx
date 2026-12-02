import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { DealerCoverage } from '../components/DealerCoverage.jsx';
import { useAuthStore } from '../stores/authStore.js';

export function DealerDetailsPage() {
  const { id } = useParams(); const client = useQueryClient();
  const role = useAuthStore((s) => s.staff?.role);
  const myDealerId = useAuthStore((s) => s.staff?.dealerId);
  const dealerSelf = ['dealer_owner', 'dealer_admin'].includes(role);
  const [payment, setPayment] = useState({ amount: '', paymentMethod: 'bank_transfer', bankName: '', transactionRef: '', paymentDate: new Date().toISOString().slice(0, 10), forMonth: new Date().toISOString().slice(0, 7), notes: '' });
  const [branch, setBranch] = useState({ code: '', name: '', city: 'Islamabad', address: '', phone: '' });
  const [area, setArea] = useState({ name: '', city: 'Islamabad', district: '' });
  const allowedId = dealerSelf && myDealerId ? String(myDealerId) : String(id);
  const query = useQuery({
    queryKey: ['dealer', allowedId],
    queryFn: async () => (await api.get(`/dealers/${allowedId}`)).data,
    enabled: Boolean(allowedId),
  });
  const submit = useMutation({ mutationFn: () => api.post(`/dealers/${allowedId}/isp-payments`, { ...payment, amount: Number(payment.amount) }), onSuccess: () => { client.invalidateQueries({ queryKey: ['dealer', allowedId] }); setPayment({ ...payment, amount: '', transactionRef: '', notes: '' }); } });
  const addBranch = useMutation({ mutationFn: () => api.post(`/dealers/${allowedId}/branches`, branch), onSuccess: () => { client.invalidateQueries({ queryKey: ['dealer', allowedId] }); setBranch({ ...branch, code:'', name:'', address:'', phone:'' }); } });
  const addArea = useMutation({ mutationFn: () => api.post(`/dealers/${allowedId}/areas`, area), onSuccess: () => { client.invalidateQueries({ queryKey: ['dealer', allowedId] }); setArea({ ...area, name:'', district:'' }); } });
  const verify = useMutation({ mutationFn: ({ paymentId, status }) => api.patch(`/dealers/isp-payments/${paymentId}/verify`, { status }), onSuccess: () => client.invalidateQueries({ queryKey: ['dealer', allowedId] }) });
  // Dealer accounts may open only their own dealer profile.
  if (dealerSelf && myDealerId && Number(id) !== Number(myDealerId)) {
    return <Navigate to={`/dealers/${myDealerId}`} replace />;
  }
  if (query.isLoading) return <LoadingState/>; if (query.error) return <ErrorState error={query.error}/>; const d = query.data;
  return <>{!dealerSelf && <Link className="back" to="/dealers"><ArrowLeft size={15}/>Back to dealers</Link>}<PageHeader eyebrow={dealerSelf ? 'My dealer profile' : d.code} title={d.businessName} description={`${d.ownerName} · ${d.city} · ${d.phone}`}/>
    <div className="metric-grid"><article className="metric green"><div><span>Wallet balance</span><strong>Rs {Number(d.walletBalance).toLocaleString()}</strong></div></article><article className="metric amber"><div><span>Outstanding dues</span><strong>Rs {Number(d.outstandingDues).toLocaleString()}</strong></div></article><article className="metric teal"><div><span>Commission</span><strong>{d.commissionValue}{d.commissionType === 'percentage' ? '%' : ' PKR'}</strong></div></article></div>
    <div className="detail-grid"><section className="panel"><span className="eyebrow">Coverage</span><h2>Branches and areas</h2><dl><dt>Branches</dt><dd>{d.branches.map((x) => x.name).join(', ') || 'None'}</dd><dt>Areas</dt><dd>{d.areas.map((x) => x.name).join(', ') || 'None'}</dd><dt>Status</dt><dd><StatusBadge value={d.status}/></dd><dt>Credit limit</dt><dd>Rs {Number(d.creditLimit).toLocaleString()}</dd></dl>{['super_admin','admin'].includes(role) && <div className="stack" style={{marginTop:20}}><form className="form-grid" onSubmit={(e)=>{e.preventDefault();addBranch.mutate();}}><label>Branch code<input required value={branch.code} onChange={(e)=>setBranch({...branch,code:e.target.value})}/></label><label>Branch name<input required value={branch.name} onChange={(e)=>setBranch({...branch,name:e.target.value})}/></label><label>City<select value={branch.city} onChange={(e)=>setBranch({...branch,city:e.target.value})}>{['Islamabad','Karachi','Rawalpindi'].map(x=><option key={x}>{x}</option>)}</select></label><button className="ghost">Add branch</button></form><form className="form-grid" onSubmit={(e)=>{e.preventDefault();addArea.mutate();}}><label>Area name<input required value={area.name} onChange={(e)=>setArea({...area,name:e.target.value})}/></label><label>City<select value={area.city} onChange={(e)=>setArea({...area,city:e.target.value})}>{['Islamabad','Karachi','Rawalpindi'].map(x=><option key={x}>{x}</option>)}</select></label><label>District<input value={area.district} onChange={(e)=>setArea({...area,district:e.target.value})}/></label><button className="ghost">Add area</button></form>
      {addBranch.isError || addArea.isError ? <p className="form-error" role="alert">{(addBranch.error || addArea.error).response?.data?.message || 'Could not save branch or area.'}</p> : null}
      <DealerCoverage dealerId={allowedId} areas={d.areas} branches={d.branches} onSave={() => Promise.all([
        client.invalidateQueries({ queryKey: ['dealer', allowedId] }),
        client.invalidateQueries({ queryKey: ['public-connection-options'] }),
      ])}/>
    </div>}</section>
    <section className="panel"><span className="eyebrow">Dealer settlement</span><h2>Submit payment to ISP</h2><form className="stack" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}><div className="form-grid"><label>Amount<input required type="number" min="1" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })}/></label><label>Method<select value={payment.paymentMethod} onChange={(e) => setPayment({ ...payment, paymentMethod: e.target.value })}><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="cheque">Cheque</option></select></label><label>Bank name<input value={payment.bankName} onChange={(e) => setPayment({ ...payment, bankName: e.target.value })}/></label><label>Reference / cheque no.<input value={payment.transactionRef} onChange={(e) => setPayment({ ...payment, transactionRef: e.target.value })}/></label><label>Payment date<input type="date" value={payment.paymentDate} onChange={(e) => setPayment({ ...payment, paymentDate: e.target.value })}/></label><label>For month<input type="month" value={payment.forMonth} onChange={(e) => setPayment({ ...payment, forMonth: e.target.value })}/></label></div><label>Notes<input value={payment.notes} onChange={(e) => setPayment({ ...payment, notes: e.target.value })}/></label>{submit.error && <div className="form-error">{submit.error.response?.data?.message || submit.error.message}</div>}<button className="primary" disabled={submit.isPending}>Submit for verification</button></form></section></div>
    <section className="panel"><h2>ISP payment history</h2><div className="table-wrap"><table><thead><tr><th>Reference</th><th>Amount</th><th>Method</th><th>Date</th><th>Month</th><th>Verification</th><th>Action</th></tr></thead><tbody>{d.ispPayments.map((p) => <tr key={p.id}><td>{p.paymentRef}</td><td>Rs {Number(p.amount).toLocaleString()}</td><td>{p.paymentMethod.replaceAll('_',' ')}</td><td>{new Date(p.paymentDate).toLocaleDateString()}</td><td>{p.forMonth || '—'}</td><td><StatusBadge value={p.verificationStatus}/></td><td>{p.verificationStatus === 'pending' && ['super_admin','admin','finance'].includes(role) ? <span style={{display:'flex',gap:6}}><button className="ghost compact" onClick={()=>verify.mutate({paymentId:p.id,status:'verified'})}>Verify</button><button className="ghost compact" onClick={()=>verify.mutate({paymentId:p.id,status:'rejected'})}>Reject</button></span> : '—'}</td></tr>)}</tbody></table></div></section>
  </>;
}
