import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useAuthStore } from '../stores/authStore.js';
import { FilterBar } from '../components/FilterBar.jsx';
import { OpsLedger } from '../components/OpsLedger.jsx';
import { formatCount } from './opsModel.js';

const aiTopics = ['billing', 'slow_speed', 'outage', 'technician', 'package', 'support', 'other'];
const feedbackTypes = ['overall', 'service', 'package', 'technician'];
const supportedCities = ['Islamabad', 'Karachi', 'Rawalpindi'];

export function FeedbackPage() {
  const staff = useAuthStore((state) => state.staff);
  const [filters, setFilters] = useState({ sentiment: '', feedbackType: '', topic: '', city: '' });
  const [selected, setSelected] = useState(null);
  const managerCities = [...new Set((staff?.locations || []).map((location) => location.city || location.name))];
  const cities = staff?.role === 'manager' ? managerCities : supportedCities;
  const query = useQuery({ queryKey: ['feedback', filters], queryFn: async () => (await api.get('/feedback', { params: filters })).data, refetchInterval: 5000 });
  const setFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));

  return <>
    <PageHeader eyebrow="Customer experience" title="Feedback and sentiment" description="Review customer feedback by selected type, city, AI topic and sentiment. Managers only see feedback from their assigned branch and location."/>
    {query.data && <OpsLedger tiles={[
      { id: 'shown', label: 'Feedback', value: formatCount(query.data.length), baseline: 'in this filter' },
      { id: 'negative', label: 'Negative', value: formatCount(query.data.filter((row) => row.sentimentLabel === 'negative').length), problem: query.data.filter((row) => row.sentimentLabel === 'negative').length > 0, baseline: 'in this filter' },
      { id: 'neutral', label: 'Neutral', value: formatCount(query.data.filter((row) => row.sentimentLabel === 'neutral').length), baseline: 'in this filter' },
      { id: 'positive', label: 'Positive', value: formatCount(query.data.filter((row) => row.sentimentLabel === 'positive').length), baseline: 'in this filter' },
    ]}/>}
    <section className="ops-board">
    <FilterBar groups={[
      { label: 'Type', value: filters.feedbackType, onChange: (feedbackType) => setFilter('feedbackType', feedbackType), options: [{ value: '', label: 'All' }, ...feedbackTypes.map((type) => ({ value: type, label: pretty(type) }))] },
      { label: 'City', value: filters.city, onChange: (city) => setFilter('city', city), options: [{ value: '', label: staff?.role === 'manager' ? 'Assigned' : 'All' }, ...cities.map((city) => ({ value: city, label: city }))] },
      { label: 'Sentiment', value: filters.sentiment, onChange: (sentiment) => setFilter('sentiment', sentiment), options: [{ value: '', label: 'All' }, { value: 'negative', label: 'Negative' }, { value: 'neutral', label: 'Neutral' }, { value: 'positive', label: 'Positive' }] },
      { label: 'Topic', value: filters.topic, onChange: (topic) => setFilter('topic', topic), options: [{ value: '', label: 'All' }, ...aiTopics.map((topic) => ({ value: topic, label: pretty(topic) }))] },
    ]}/>
    {query.isLoading ? <LoadingState/> : query.error ? <ErrorState error={query.error}/> : <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Feedback</th><th>Sentiment analysis</th><th>AI topic</th><th>Submitted</th></tr></thead><tbody>{query.data.map((feedback) => <tr key={feedback.id}><td className="person"><Link to={`/customers/${feedback.customer.id}`}><strong>{feedback.customer.fullName}</strong></Link><small>{feedback.customer.city} · @{feedback.customer.username}</small></td><td><strong>{feedbackTitle(feedback)}</strong><small className="block muted complaint-preview">{feedback.body}</small><button className="text-button" onClick={() => setSelected(feedback)}>View complete feedback</button></td><td>{['analyzed','completed'].includes(feedback.sentimentAnalysisStatus) ? <div className="analysis-stack"><span className={`sentiment-pill sentiment-${feedback.sentimentLabel}`}>{pretty(feedback.sentimentLabel)}</span><small>Model confidence: {rawConfidence(feedback.sentimentConfidence)}</small></div> : <span className="muted">Analysis unavailable</span>}</td><td>{feedback.sentimentTopic ? <strong>{pretty(feedback.sentimentTopic)}</strong> : '—'}</td><td>{new Date(feedback.createdAt).toLocaleString()}</td></tr>)}</tbody></table>{!query.data.length && <div className="table-footer">No feedback matches these filters.</div>}</div>}
    </section>
    {selected && <FeedbackModal feedback={selected} onClose={() => setSelected(null)}/>}
  </>;
}

function FeedbackModal({ feedback, onClose }) {
  return <div className="modal-backdrop"><section className="modal complaint-modal"><div className="panel-heading"><div><span className="eyebrow">Feedback #{feedback.id}</span><h2>{feedbackTitle(feedback)}</h2></div><button className="ghost" onClick={onClose}>Close</button></div><p className="complaint-body">{feedback.body}</p><div className="billing-grid"><div><small>Customer</small><strong>{feedback.customer.fullName}</strong></div><div><small>City</small><strong>{feedback.customer.city}</strong></div><div><small>Feedback type</small><strong>{pretty(feedback.feedbackType || 'overall')}</strong></div><div><small>Selected item</small><strong>{feedback.feedbackReferenceName || 'WANCOM overall'}</strong></div><div><small>Sentiment</small><strong>{pretty(feedback.sentimentLabel || 'unavailable')}</strong></div><div><small>AI topic</small><strong>{pretty(feedback.sentimentTopic || '—')}</strong></div><div><small>Python model confidence</small><strong>{rawConfidence(feedback.sentimentConfidence)}</strong></div></div><p className="muted">Model: {feedback.sentimentModelVersion || '—'}</p></section></div>;
}

function feedbackTitle(feedback) { return `${pretty(feedback.feedbackType || 'overall')} Feedback${feedback.feedbackReferenceName ? ` · ${feedback.feedbackReferenceName}` : ''}`; }
function pretty(value) { return String(value || '').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function rawConfidence(value) { return value == null ? '—' : String(value); }
