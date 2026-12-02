import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, UserPlus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { ErrorState, LoadingState } from '../../components/LoadingState.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { StatusBadge } from '../../components/StatusBadge.jsx';
import { useAuthStore } from '../../stores/authStore.js';
import { OpsLedger } from '../../components/OpsLedger.jsx';
import { formatCount } from '../opsModel.js';

export function StaffDirectory({ mode }) {
  const [showCreate, setShowCreate] = useState(false);
  const [managerTarget, setManagerTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const queryClient = useQueryClient();
  const me = useAuthStore((state) => state.staff);
  const staff = useQuery({ queryKey: ['staff'], queryFn: async () => (await api.get('/staff')).data });
  const locations = useQuery({ queryKey: ['locations'], queryFn: async () => (await api.get('/locations')).data });
  const dealers = useQuery({ queryKey: ['dealers'], queryFn: async () => (await api.get('/dealers')).data, enabled: showCreate && mode !== 'managers' && me.role === 'super_admin' });
  const rows = (staff.data || []).filter((row) => mode !== 'managers' || row.role === 'manager');

  async function toggleDisabled(row) {
    await api.patch(`/staff/${row.id}`, { status: row.status === 'active' ? 'disabled' : 'active' });
    queryClient.invalidateQueries({ queryKey: ['staff'] });
  }

  return <>
    <PageHeader
      eyebrow="Access control"
      title={mode === 'managers' ? 'Managers' : 'Staff users'}
      description={mode === 'managers' ? 'Assign WANCOM branch managers to locations with configured coverage.' : 'Manage administrators and managers from one directory.'}
      actions={<button className="primary" onClick={() => setShowCreate(true)}><UserPlus size={17}/>Add {mode === 'managers' ? 'manager' : 'staff user'}</button>}
    />
    {staff.data && <OpsLedger tiles={[
      { id: 'people', label: mode === 'managers' ? 'Managers' : 'Staff', value: formatCount(rows.length) },
      { id: 'active', label: 'Active', value: formatCount(rows.filter((row) => row.status === 'active').length) },
      { id: 'disabled', label: 'Disabled', value: formatCount(rows.filter((row) => row.status !== 'active').length), problem: rows.some((row) => row.status !== 'active') },
    ]}/>}
    {staff.isLoading ? <LoadingState/> : staff.error ? <ErrorState error={staff.error}/> :
      <div className="table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Locations</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {rows.map((row) => <tr key={row.id}>
          <td className="person"><strong>{row.name}</strong><small>{row.email}</small></td>
          <td>{row.role.replace('_', ' ')}</td>
          <td>{row.locations.map((entry) => entry.location.name).join(', ') || 'All / not scoped'}</td>
          <td><StatusBadge value={row.status}/></td>
          <td><div style={{ display: 'flex', gap: 8 }}>
            <button className="ghost" disabled={row.id === me.id} onClick={() => toggleDisabled(row)}>{row.status === 'active' ? 'Disable' : 'Enable'}</button>
            {row.role === 'manager' && <button className="ghost" type="button" onClick={() => setManagerTarget(row)}>Assign location</button>}
            {me.role === 'super_admin' && row.role !== 'super_admin' && row.id !== me.id &&
              <button className="ghost" style={{ color: '#a44234' }} onClick={() => setDeleteTarget(row)}><Trash2 size={15}/>Delete</button>}
          </div></td>
        </tr>)}
      </tbody></table></div>}
    {showCreate && <StaffForm managerOnly={mode === 'managers'} actorRole={me.role} locations={locations.data || []} dealers={dealers.data || []} onClose={() => setShowCreate(false)} onSaved={() => { setShowCreate(false); queryClient.invalidateQueries({ queryKey: ['staff'] }); }}/>}
    {managerTarget && <ManagerAssignment staff={managerTarget} locations={locations.data || []} onClose={() => setManagerTarget(null)}
      onSaved={() => { setManagerTarget(null); queryClient.invalidateQueries({ queryKey: ['staff'] }); }}/>}
    {deleteTarget && <DeleteStaffDialog staff={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={() => { setDeleteTarget(null); queryClient.invalidateQueries({ queryKey: ['staff'] }); }}/>}
  </>;
}

function DeleteStaffDialog({ staff, onClose, onDeleted }) {
  const [confirmationName, setConfirmationName] = useState('');
  const [error, setError] = useState('');
  const matches = confirmationName.trim() === staff.name;
  async function submit(event) {
    event.preventDefault();
    if (!matches) return;
    try {
      await api.delete(`/staff/${staff.id}`, { data: { confirmationName } });
      onDeleted();
    } catch (failure) {
      setError(failure.response?.data?.message || failure.message);
    }
  }
  return <div className="modal-backdrop"><form className="modal" onSubmit={submit}>
    <div className="panel-heading"><div><span className="eyebrow">Permanent action</span><h2>Delete {staff.role.replace('_', ' ')}</h2></div><button type="button" className="ghost" onClick={onClose}>Cancel</button></div>
    <p>This permanently deletes <strong>{staff.name}</strong>. To confirm, enter the exact associated name below.</p>
    <label>Enter “{staff.name}”<input autoFocus value={confirmationName} onChange={(event) => setConfirmationName(event.target.value)} /></label>
    {error && <div className="form-error">{error}</div>}
    <button className="primary wide" style={{ background: matches ? '#9f352b' : '#9aa9a5' }} disabled={!matches}><Trash2 size={17}/>Permanently delete</button>
  </form></div>;
}

function StaffForm({ managerOnly, actorRole, locations, dealers, onClose, onSaved }) {
  const [form, setForm] = useState({ username: '', name: '', email: '', phone: '', employeeCode: '', password: '', role: managerOnly || actorRole === 'admin' ? 'manager' : 'admin', dealerId: null, allowedBranchIds: [], locationIds: [] });
  const [error, setError] = useState('');
  const superRoles = ['admin','manager','finance','noc','support','technician','dealer_owner','dealer_admin','billing_staff','support_staff','field_agent'];
  const adminRoles = ['manager','finance','noc','support','technician'];
  const roles = actorRole === 'super_admin' ? superRoles : adminRoles;
  const dealerRole = ['dealer_owner','dealer_admin','billing_staff','support_staff','field_agent'].includes(form.role);
  function toggle(id) { setForm({ ...form, locationIds: form.locationIds.includes(id) ? form.locationIds.filter((value) => value !== id) : [...form.locationIds, id] }); }
  async function submit(event) { event.preventDefault(); try { await api.post('/staff', { ...form, username: form.username.trim() || undefined }); onSaved(); } catch (failure) { setError(failure.response?.data?.message || failure.message); } }
  return <div className="modal-backdrop"><form className="modal" onSubmit={submit}>
    <div className="panel-heading"><div><span className="eyebrow">Access control</span><h2>New staff user</h2></div><button type="button" className="ghost" onClick={onClose}>Close</button></div>
    <div className="form-grid">
      <label>Name<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></label>
      <label>Username<input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })}/></label>
      <label>Email<input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })}/></label>
      <label>Phone<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })}/></label>
      <label>Employee code<input value={form.employeeCode} onChange={(event) => setForm({ ...form, employeeCode: event.target.value })}/></label>
      <label>Temporary password<input required minLength="8" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })}/></label>
      {!managerOnly && <label>Role<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value, dealerId: null, allowedBranchIds: [], locationIds: [] })}>{roles.map((role) => <option key={role} value={role}>{role.replaceAll('_',' ')}</option>)}</select></label>}
      {dealerRole && <label>Assigned dealer<select required value={form.dealerId || ''} onChange={(event) => setForm({ ...form, dealerId: Number(event.target.value) || null, allowedBranchIds: [] })}><option value="">Select dealer</option>{dealers.map((dealer) => <option key={dealer.id} value={dealer.id}>{dealer.businessName} ({dealer.code})</option>)}</select></label>}
      {form.role === 'manager' && <ManagerLocationSelect locations={locations} locationId={form.locationIds[0]}
        onChange={(location) => setForm({ ...form, locationIds: location ? [location.id] : [], allowedBranchIds: location ? [location.branch.id] : [] })}/>}
    </div>
    {['support','technician'].includes(form.role) && <fieldset><legend>Assigned locations</legend><div className="check-grid">{locations.map((location) => <label key={location.id}><input type="checkbox" checked={form.locationIds.includes(location.id)} onChange={() => toggle(location.id)}/>{location.name} <small>({location.city || location.name})</small></label>)}</div></fieldset>}
    {error && <div className="form-error">{error}</div>}<button className="primary wide">Create staff account</button>
  </form></div>;
}


function ManagerLocationSelect({ locations, locationId, onChange }) {
  const choices = locations.filter((location) => location.isActive && location.branch?.isActive && location.branch.dealerId === null);
  return <label>Managed location and branch
    <select required value={choices.some((location) => location.id === locationId) ? locationId : ''}
      onChange={(event) => onChange(choices.find((location) => location.id === Number(event.target.value)))}>
      <option value="">Select a WANCOM location</option>
      {choices.map((location) => <option key={location.id} value={location.id}>{location.name} · {location.city}</option>)}
    </select>
    {choices.length === 0 && <small>Add coverage to an active location to make its branch available.</small>}
  </label>;
}

function ManagerAssignment({ staff, locations, onClose, onSaved }) {
  const [location, setLocation] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (!location || saving) return;
    setSaving(true);
    setError('');
    try {
      await api.patch('/staff/' + staff.id, { dealerId: null, locationIds: [location.id], allowedBranchIds: [location.branch.id] });
      onSaved();
    } catch (failure) {
      setError(failure.response?.data?.message || 'Could not assign the location.');
    } finally {
      setSaving(false);
    }
  }

  return <div className="modal-backdrop"><form className="modal stack" onSubmit={submit}>
    <div className="panel-heading"><h2>Assign {staff.name} to a branch</h2><button className="ghost" type="button" disabled={saving} onClick={onClose}>Cancel</button></div>
    <ManagerLocationSelect locations={locations} locationId={location?.id} onChange={setLocation}/>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary" disabled={saving || !location}>Save assignment</button>
  </form></div>;
}
