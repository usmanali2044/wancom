import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronRight, ClipboardList, MessageSquare, Wrench } from 'lucide-react';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useAuthStore } from '../stores/authStore.js';
import './field-workspace.css';

const base = '/technician-jobs';
const jobTypes = ['installation', 'maintenance', 'repair'];
const dayFormat = new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' });
const pakistanDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Karachi' });
const category = { network: 'Network issue', billing: 'Billing and pricing', general: 'General service query' };
const jobDate = (value) => value ? dayFormat.format(new Date(value)) : '—';
const sameDay = (value) => value && pakistanDate.format(new Date(value)) === pakistanDate.format(new Date());
const failure = (error) => error?.response?.data?.message || 'Could not save this change. Try again.';
const get = async (path, params) => (await api.get(base + path, { params })).data;

function JobCard({ job, fieldOnly, onUpdate, busy }) {
  const [note, setNote] = useState('');
  return <article className="panel field-job">
    <header><div><span className="field-reference">{job.jobNumber}</span><h2>{job.jobType}</h2></div><StatusBadge value={job.status}/></header>
    <p>{job.description || 'Subscriber field visit'}</p>
    <dl>
      {!fieldOnly && <><dt>Assigned to</dt><dd>{job.technician?.staff.name || '—'}</dd></>}
      <dt>Customer</dt><dd>#{job.customerId}</dd>
      <dt>{job.supportTicketId ? 'Assigned on' : 'Scheduled visit'}</dt><dd>{jobDate(job.scheduledAt)}</dd>
      {job.address || job.city ? <><dt>Location</dt><dd>{[job.address, job.city].filter(Boolean).join(', ')}</dd></> : null}
      {job.startedAt && <><dt>Started</dt><dd>{jobDate(job.startedAt)}</dd></>}
      {job.completedAt && <><dt>Completed</dt><dd>{jobDate(job.completedAt)}</dd></>}
      {job.completionNote && <><dt>Completion notes</dt><dd>{job.completionNote}</dd></>}
    </dl>
    {job.status === 'in_progress' && <label>Completion notes<textarea value={note} maxLength={1500} onChange={(event) => setNote(event.target.value)}/></label>}
    <div className="field-actions">
      {job.status === 'scheduled' && <button className="primary" disabled={busy} onClick={() => onUpdate(job.id, 'in_progress')}>Start job</button>}
      {job.status === 'in_progress' && <button className="primary" disabled={busy} onClick={() => onUpdate(job.id, 'completed', note)}>Complete job</button>}
      {!fieldOnly && ['scheduled', 'in_progress'].includes(job.status) &&
        <button className="ghost" disabled={busy} onClick={() => onUpdate(job.id, 'cancelled')}>Cancel job</button>}
    </div>
  </article>;
}

function ProfileForm({ person, areas, onSaved }) {
  const [skills, setSkills] = useState(() => Array.isArray(person.skills) ? person.skills.filter((skill) => jobTypes.includes(skill)) : []);
  const [coverage, setCoverage] = useState(() => Array.isArray(person.assignedAreaIds) ? person.assignedAreaIds.filter((id) => areas.some((area) => area.id === id)) : []);
  const [limit, setLimit] = useState(person.maxJobsPerDay);
  const [available, setAvailable] = useState(person.isAvailable);
  const save = useMutation({ mutationFn: () => api.patch(base + '/profiles/' + person.id, {
    skills, assignedAreaIds: coverage, maxJobsPerDay: Number(limit), isAvailable: available,
  }), onSuccess: onSaved });
  return <form className="panel field-profile" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
    <h2>{person.staff.name}</h2>
    <p className="muted">{person._count.jobs} jobs on today’s schedule</p>
    <fieldset><legend>Skills</legend><div className="field-checks">{jobTypes.map((skill) => <label key={skill}>
      <input type="checkbox" checked={skills.includes(skill)} onChange={(event) => setSkills(event.target.checked ? [...skills, skill] : skills.filter((it) => it !== skill))}/>{skill}
    </label>)}</div></fieldset>
    <fieldset><legend>Service areas</legend><div className="field-checks field-areas">{areas.map((area) => <label key={area.id}>
      <input type="checkbox" checked={coverage.includes(area.id)} onChange={(event) => setCoverage(event.target.checked ? [...coverage, area.id] : coverage.filter((it) => it !== area.id))}/>
      {area.name} · {area.city} · {area.branch?.name}
    </label>)}{areas.length === 0 && <p className="muted">No active service areas.</p>}</div></fieldset>
    <div className="field-actions"><label>Daily job limit<input type="number" value={limit} min="1" max="30" required onChange={(event) => setLimit(event.target.value)}/></label>
      <label className="field-toggle"><input type="checkbox" checked={available} onChange={(event) => setAvailable(event.target.checked)}/>Available for work</label></div>
    {save.isError && <p className="form-error" role="alert">{failure(save.error)}</p>}
    {save.isSuccess && <p role="status">Profile saved.</p>}
    <button className="primary" disabled={save.isPending}>Save profile</button>
  </form>;
}

function NewJob({ people, onSaved }) {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState(null);
  const [skill, setSkill] = useState('installation');
  const [technician, setTechnician] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const customers = useQuery({ queryKey: ['field-customers', search], queryFn: () => get('/customers', { search }), enabled: Boolean(search) });
  const eligible = customer ? people.filter((person) => person.isAvailable && person.skills?.includes(skill) && person.assignedAreaIds?.includes(customer.areaId)) : [];
  const save = useMutation({ mutationFn: () => api.post(base, {
    customerId: customer.id, technicianId: Number(technician), jobType: skill, description: notes,
    scheduledAt: date + ':00+05:00',
  }), onSuccess: onSaved });
  return <div className="panel field-profile">
    <h2>Assign a visit</h2>
    <form className="field-actions" onSubmit={(event) => { event.preventDefault(); setSearch(text.trim()); setCustomer(null); setTechnician(''); }}>
      <label>Find subscriber<input value={text} onChange={(event) => setText(event.target.value)} required maxLength={80}/></label>
      <button className="ghost" type="submit">Search subscribers</button>
    </form>
    {search && <div className="field-results">
      {customers.isPending && <p>Searching…</p>}
      {customers.isError && <p role="alert">{failure(customers.error)}</p>}
      {customers.data?.length === 0 && <p>No subscribers found.</p>}
      {customers.data?.map((person) => <button className="ghost" type="button" aria-pressed={customer?.id === person.id} key={person.id}
        onClick={() => { setCustomer(person); setTechnician(''); }}>{person.fullName} · @{person.username}</button>)}
    </div>}
    {customer && <form className="field-profile" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <div className="form-grid"><label>Job type<select value={skill} onChange={(event) => { setSkill(event.target.value); setTechnician(''); }}>
        {jobTypes.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
      <label>Technician<select value={technician} required onChange={(event) => setTechnician(event.target.value)}>
        <option value="">Select technician</option>{eligible.map((person) => <option key={person.id} value={person.id}>{person.staff.name}</option>)}</select></label></div>
      {!eligible.length && <p className="muted">No available technician has this skill and coverage area.</p>}
      <label>Visit time (Pakistan)<input type="datetime-local" value={date} required onChange={(event) => setDate(event.target.value)}/></label>
      <label>Job notes<textarea value={notes} maxLength={1500} onChange={(event) => setNotes(event.target.value)}/></label>
      {save.isError && <p className="form-error" role="alert">{failure(save.error)}</p>}
      <button className="primary" disabled={save.isPending || !technician}>Assign job</button>
    </form>}
  </div>;
}

function TicketDetail({ row }) {
  const client = useQueryClient();
  const [reply, setReply] = useState('');
  const [selected, setSelected] = useState('');
  const ticket = useQuery({ queryKey: ['field-ticket', row.id], queryFn: () => get('/tickets/' + row.id) });
  const update = useMutation({ mutationFn: ({ action, data }) => api.post(base + '/tickets/' + row.id + '/' + action, data),
    onSuccess: (_, args) => {
      if (args.action === 'reply') setReply('');
      for (const queryKey of [['field-ticket', row.id], ['field-tickets'], ['technician-jobs']]) void client.invalidateQueries({ queryKey });
    },
  });
  if (ticket.isPending) return <LoadingState/>;
  if (ticket.isError) return <ErrorState error={ticket.error}/>;
  return <div className="field-ticket-detail">
    {ticket.data.messages.map((message, i) => <p key={i}><strong>{message.role === 'user' ? 'Customer' : message.staff ? 'Staff' : 'Assistant'}</strong>{message.content}</p>)}
    {row.status === 'visit_requested' && (!row.job || row.job.status === 'cancelled') && <div className="field-actions">
      {ticket.data.suggestions.length ? <>
        <label>Suggested technicians<select value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Assign best match</option>{ticket.data.suggestions.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.jobsToday} today</option>)}</select></label>
        <button className="primary" disabled={update.isPending} onClick={() => update.mutate({ action: 'assign', data: selected ? { technicianId: Number(selected) } : {} })}>Assign visit</button>
      </> : <p className="muted">No eligible repair technician covers this area today.</p>}
    </div>}
    {row.status !== 'resolved' && <form onSubmit={(event) => { event.preventDefault(); update.mutate({ action: 'reply', data: { text: reply } }); }}>
      <label>Reply to customer<textarea value={reply} maxLength={1500} required onChange={(event) => setReply(event.target.value)}/></label>
      <button className="ghost" disabled={update.isPending || !reply.trim()}>Send reply</button>
    </form>}
    {update.isError && <p className="form-error" role="alert">{failure(update.error)}</p>}
  </div>;
}

export function TechnicianJobsPage() {
  const current = useAuthStore((state) => state.staff);
  const fieldOnly = current.role === 'technician';
  const canManage = !fieldOnly && (current.permissions?.find((entry) => entry.resource === 'technician_jobs' && entry.action === 'manage')?.isGranted ?? ['super_admin', 'admin', 'noc', 'support'].includes(current.role));
  const client = useQueryClient();
  const [view, setView] = useState('jobs');
  const [jobFilter, setJobFilter] = useState('today');
  const [ticketFilter, setTicketFilter] = useState('open');
  const jobs = useQuery({ queryKey: ['technician-jobs'], queryFn: () => get(''), refetchInterval: 15000 });
  const profiles = useQuery({ queryKey: ['field-profiles'], queryFn: () => get('/profiles'), enabled: canManage && ['profiles', 'assign'].includes(view) });
  const tickets = useQuery({ queryKey: ['field-tickets'], queryFn: () => get('/tickets'), enabled: canManage && view === 'tickets', refetchInterval: 10000 });
  const [expanded, setExpanded] = useState(null);
  const refreshJobs = () => Promise.all(['technician-jobs', 'field-tickets', 'field-profiles'].map((key) => client.invalidateQueries({ queryKey: [key] })));
  const update = useMutation({ mutationFn: ({ id, status, completionNote }) => api.patch(base + '/' + id, { status, completionNote }), onSuccess: refreshJobs });
  const today = (jobs.data || []).filter((job) => sameDay(job.scheduledAt) || sameDay(job.startedAt) || sameDay(job.completedAt));
  const filtered = jobFilter === 'today' ? today : jobFilter === 'completed' ? (jobs.data || []).filter((job) => job.status === 'completed') : jobs.data || [];
  const visibleTickets = (tickets.data || []).filter((row) => ticketFilter === 'all' || (row.status === 'resolved') === (ticketFilter === 'resolved'));
  const tabs = [['jobs', 'Jobs', ClipboardList], ['tickets', 'Support tickets', MessageSquare], ['profiles', 'Technician profiles', Wrench], ['assign', 'Assign a visit', CalendarDays]];

  return <div className="field-workspace">
    <PageHeader title={fieldOnly ? 'My field jobs' : 'Technician operations'} description={fieldOnly ? 'Review your visits, record progress and log completed work.' : 'Manage coverage, dispatch visits and follow customer support tickets.'}/>
    {canManage && <nav className="field-tabs" aria-label="Technician operations">{tabs.map(([id, label, Icon]) =>
      <button type="button" className="ghost" aria-pressed={view === id} key={id} onClick={() => setView(id)}><Icon size={17} aria-hidden="true"/>{label}</button>)}</nav>}
    {view === 'jobs' && <>
      <div className="field-stats">{[['Visits today', today.length], ['In progress', today.filter((job) => job.status === 'in_progress').length], ['Completed today', today.filter((job) => sameDay(job.completedAt)).length]].map(([label, value]) =>
        <div key={label}><span>{label}</span><strong>{jobs.data ? value : '—'}</strong></div>)}</div>
      <label className="field-filter">Job history<select value={jobFilter} onChange={(event) => setJobFilter(event.target.value)}>
        <option value="today">Today</option><option value="all">All recent jobs</option><option value="completed">Completed jobs</option>
      </select></label>
      {jobs.isPending ? <LoadingState/> : jobs.isError ? <ErrorState error={jobs.error}/> : null}
      {update.isError && <p className="form-error" role="alert">{failure(update.error)}</p>}
      {jobs.isSuccess && filtered.length === 0 && <p className="panel muted">No jobs in this view.</p>}
      <div className="field-grid">{filtered.map((job) => <JobCard key={job.id} job={job} fieldOnly={fieldOnly} busy={update.isPending}
        onUpdate={(id, status, completionNote) => update.mutate({ id, status, completionNote })}/>)}</div>
    </>}
    {canManage && ['profiles', 'assign'].includes(view) && <>
      {profiles.isPending ? <LoadingState/> : profiles.isError ? <ErrorState error={profiles.error}/> : profiles.data.people.length === 0 ?
        <p className="panel muted">Create an active staff account with the Technician role to set up coverage.</p> : view === 'assign' ?
          <NewJob people={profiles.data.people} onSaved={async () => { await refreshJobs(); setJobFilter('all'); setView('jobs'); }}/> :
          <div className="field-grid">{profiles.data.people.map((person) => <ProfileForm key={person.id} person={person} areas={profiles.data.areas} onSaved={refreshJobs}/>)}</div>}
    </>}
    {canManage && view === 'tickets' && <>
      <label className="field-filter">Ticket status<select value={ticketFilter} onChange={(event) => setTicketFilter(event.target.value)}>
        <option value="open">Open tickets</option><option value="resolved">Resolved tickets</option><option value="all">All recent tickets</option>
      </select></label>
      {tickets.isPending ? <LoadingState/> : tickets.isError ? <ErrorState error={tickets.error}/> : visibleTickets.length === 0 ?
        <p className="panel muted">No support tickets in this view.</p> : <div className="field-tickets">{visibleTickets.map((row) => <article className="panel" key={row.id}>
          <button className="field-disclosure" type="button" aria-expanded={expanded === row.id} onClick={() => setExpanded(expanded === row.id ? null : row.id)}>
            <span><small>{row.number} · {category[row.category]}</small><strong>{row.subject}</strong>
              <span>{row.customer.fullName}{row.customer.city ? ' · ' + row.customer.city : ''}</span></span>
            <StatusBadge value={row.status === 'resolved' ? 'resolved' : row.job?.status === 'cancelled' ? 'awaiting_assignment' : row.job?.status || row.state}/><ChevronRight size={17} aria-hidden="true"/>
          </button>
          {expanded === row.id && <TicketDetail row={row}/>}
        </article>)}</div>}
    </>}
  </div>;
}
