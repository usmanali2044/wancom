import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api.js';
import { ErrorState, LoadingState } from '../components/LoadingState.jsx';
import { FilterBar } from '../components/FilterBar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { useAuthStore } from '../stores/authStore.js';

export function BillingReportsPage() {
  const role = useAuthStore((s) => s.staff?.role);
  const [city, setCity] = useState('');
  const query = useQuery({
    queryKey: ['billing-report', city],
    enabled: role !== 'manager',
    queryFn: async () => (await api.get('/billing/reports/payment-status', { params: { city: city || undefined } })).data,
  });
  const notifications = useQuery({
    queryKey: ['billing-notifications'],
    queryFn: async () => (await api.get('/billing/notifications', { params: { limit: 30 } })).data,
  });
  const monthly = useQuery({ queryKey: ['billing-monthly-summary'], queryFn: async () => (await api.get('/billing/reports/monthly-summary')).data });

  if (role === 'manager') {
    return (
      <>
        <PageHeader eyebrow="Billing" title="Reports" description="Staff-wide payment reports are limited to Admin and Super Admin." />
        <section className="panel"><p className="muted">Managers can view city-scoped invoices and payments from the Billing dashboard and invoice list.</p></section>
      </>
    );
  }

  if (query.isLoading) return <LoadingState />;
  if (query.error) return <ErrorState error={query.error} />;
  const r = query.data;

  return (
    <>
      <PageHeader eyebrow="Billing" title="Payment status report" description="Aggregated invoice and collection metrics from Billing Service." />
      <FilterBar groups={[
        { label: 'City', value: city, onChange: setCity, options: [{ value: '', label: 'All' }, ...['Islamabad', 'Karachi', 'Rawalpindi'].map((item) => ({ value: item, label: item }))] },
      ]}/>
      <div className="metric-grid">
        <article className="metric teal"><div><span>Invoice count</span><strong>{r.invoiceCount}</strong></div></article>
        <article className="metric navy"><div><span>Invoice value</span><strong>Rs {r.invoiceValue}</strong></div></article>
        <article className="metric green"><div><span>Collected</span><strong>Rs {r.collectedAmount}</strong></div></article>
        <article className="metric amber"><div><span>Outstanding</span><strong>Rs {r.outstandingAmount}</strong></div></article>
        <article className="metric red"><div><span>Collection rate</span><strong>{r.collectionRate}%</strong></div></article>
      </div>
      <div className="detail-grid">
        <section className="panel">
          <h2>Customer payment mix</h2>
          <dl>
            <dt>Paid customers</dt><dd>{r.paidCustomers}</dd>
            <dt>Unpaid customers</dt><dd>{r.unpaidCustomers}</dd>
            <dt>Partial customers</dt><dd>{r.partialCustomers}</dd>
            <dt>Advance credit total</dt><dd>Rs {r.advanceCreditTotal}</dd>
            <dt>Overdue amount</dt><dd>Rs {r.overdueAmount}</dd>
          </dl>
        </section>
        <section className="panel">
          <h2>Method totals</h2>
          <dl>
            {Object.entries(r.paymentMethodTotals || {}).map(([method, amount]) => (
              <div key={method} style={{ display: 'contents' }}>
                <dt>{method}</dt>
                <dd>Rs {amount}</dd>
              </div>
            ))}
          </dl>
          {!Object.keys(r.paymentMethodTotals || {}).length && <p className="muted">No collected payments in range.</p>}
        </section>
      </div>
      {monthly.data && <section className="panel" style={{ marginTop: 18 }}><span className="eyebrow">{monthly.data.period}</span><h2>Monthly billing summary</h2><dl><dt>Total billed</dt><dd>Rs {monthly.data.totalBilledPkr}</dd><dt>Total collected</dt><dd>Rs {monthly.data.totalCollectedPkr}</dd><dt>Pending</dt><dd>Rs {monthly.data.totalPendingPkr}</dd><dt>Paid invoices</dt><dd>{monthly.data.paidInvoices} / {monthly.data.totalInvoices}</dd><dt>Suspended customers</dt><dd>{monthly.data.suspendedCustomers}</dd></dl></section>}
      <section className="panel" style={{ marginTop: 18 }}>
        <span className="eyebrow">Notifications</span>
        <h2>Email / SMS delivery log</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Customer</th><th>Channel</th><th>Template</th><th>Destination</th><th>Status</th><th>When</th></tr></thead>
            <tbody>
              {(notifications.data?.items || []).map((n) => (
                <tr key={n.id}>
                  <td>#{n.customerId}</td>
                  <td>{n.channel}</td>
                  <td>{n.template}</td>
                  <td>{n.destinationMasked}</td>
                  <td>{n.status === 'demo_logged' ? 'Logged' : n.status}</td>
                  <td>{new Date(n.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
