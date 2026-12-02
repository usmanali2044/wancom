import { prisma } from '../../db/prisma.js';
import { addMoney, money } from '../../lib/money.js';

export async function dashboardSummary({ cities, dealerIds, branchIds } = {}) {
  const cityFilter = cities?.length ? { city: { in: cities } } : {};
  const dealerFilter = dealerIds?.length ? { dealerId: { in: dealerIds.map(Number) } } : {};
  const branchFilter = branchIds?.length ? { branchId: { in: branchIds.map(Number) } } : {};
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const invoices = await prisma.invoice.findMany({
    where: {
      ...cityFilter,
      ...dealerFilter,
      ...branchFilter,
      status: { not: 'void' },
    },
  });
  const payments = await prisma.payment.findMany({
    where: {
      ...cityFilter,
      ...dealerFilter,
      ...branchFilter,
      status: 'succeeded',
      receivedAt: { gte: monthStart },
    },
  });

  const issuedThisMonth = invoices.filter((i) => i.issuedAt >= monthStart);
  const outstanding = invoices.filter((i) => ['issued', 'partial', 'overdue'].includes(i.status));
  const overdue = invoices.filter((i) => i.status === 'overdue');

  const byCity = {};
  for (const city of ['Islamabad', 'Karachi', 'Rawalpindi']) {
    const cityInvoices = outstanding.filter((i) => i.city === city);
    const cityCollected = payments.filter((p) => p.city === city);
    byCity[city] = {
      outstanding: cityInvoices.reduce((s, i) => addMoney(s, i.balanceDue), 0),
      collected: cityCollected.reduce((s, p) => addMoney(s, p.amount), 0),
    };
  }

  const methodBreakdown = {};
  for (const payment of payments) {
    methodBreakdown[payment.method] = addMoney(methodBreakdown[payment.method] || 0, payment.amount);
  }

  const recent = await prisma.payment.findMany({
    where: { ...cityFilter, ...dealerFilter, ...branchFilter },
    orderBy: { createdAt: 'desc' },
    take: 10,
    include: { invoice: true },
  });

  const upcoming = await prisma.invoice.findMany({
    where: {
      ...cityFilter,
      ...dealerFilter,
      ...branchFilter,
      status: { in: ['issued', 'partial'] },
      dueAt: { gte: now },
    },
    orderBy: { dueAt: 'asc' },
    take: 10,
  });

  const paidCustomers = new Set(invoices.filter((i) => i.status === 'paid').map((i) => i.customerId)).size;
  const partialCustomers = new Set(invoices.filter((i) => i.status === 'partial').map((i) => i.customerId)).size;
  const overdueCustomers = new Set(overdue.map((i) => i.customerId)).size;

  return {
    totalIssuedThisMonth: issuedThisMonth.reduce((s, i) => addMoney(s, i.total), 0),
    totalCollected: payments.reduce((s, p) => addMoney(s, p.amount), 0),
    outstandingAmount: outstanding.reduce((s, i) => addMoney(s, i.balanceDue), 0),
    overdueAmount: overdue.reduce((s, i) => addMoney(s, i.balanceDue), 0),
    counts: { paidCustomers, partialCustomers, overdueCustomers },
    collectionsByCity: byCity,
    paymentMethodBreakdown: methodBreakdown,
    recentTransactions: recent,
    upcomingDue: upcoming,
  };
}

export async function paymentStatusReport(filters = {}) {
  const whereInvoice = { status: { not: 'void' } };
  const wherePayment = { status: 'succeeded' };
  if (filters.cities?.length) {
    whereInvoice.city = { in: filters.cities };
    wherePayment.city = { in: filters.cities };
  }
  if (filters.city) {
    whereInvoice.city = filters.city;
    wherePayment.city = filters.city;
  }
  if (filters.status) whereInvoice.status = filters.status;
  if (filters.packageName) whereInvoice.packageName = filters.packageName;
  if (filters.method) wherePayment.method = filters.method;
  if (filters.dealerId) { whereInvoice.dealerId = Number(filters.dealerId); wherePayment.dealerId = Number(filters.dealerId); }
  if (filters.dealerIds?.length) { whereInvoice.dealerId = { in: filters.dealerIds.map(Number) }; wherePayment.dealerId = { in: filters.dealerIds.map(Number) }; }
  if (filters.from || filters.to) {
    whereInvoice.issuedAt = {};
    wherePayment.receivedAt = {};
    if (filters.from) {
      whereInvoice.issuedAt.gte = new Date(filters.from);
      wherePayment.receivedAt.gte = new Date(filters.from);
    }
    if (filters.to) {
      whereInvoice.issuedAt.lte = new Date(filters.to);
      wherePayment.receivedAt.lte = new Date(filters.to);
    }
  }

  const [invoices, payments, credits] = await Promise.all([
    prisma.invoice.findMany({ where: whereInvoice }),
    prisma.payment.findMany({ where: wherePayment }),
    prisma.billingProfile.aggregate({
      where: filters.cities?.length ? { city: { in: filters.cities } } : filters.city ? { city: filters.city } : {},
      _sum: { creditBalance: true },
    }),
  ]);

  const invoiceCount = invoices.length;
  const invoiceValue = invoices.reduce((s, i) => addMoney(s, i.total), 0);
  const collectedAmount = payments.reduce((s, p) => addMoney(s, p.amount), 0);
  const outstandingAmount = invoices
    .filter((i) => ['issued', 'partial', 'overdue'].includes(i.status))
    .reduce((s, i) => addMoney(s, i.balanceDue), 0);
  const overdueAmount = invoices
    .filter((i) => i.status === 'overdue')
    .reduce((s, i) => addMoney(s, i.balanceDue), 0);
  const collectionRate = invoiceValue > 0 ? Number(((collectedAmount / invoiceValue) * 100).toFixed(2)) : 0;

  const methodTotals = {};
  for (const payment of payments) {
    methodTotals[payment.method] = addMoney(methodTotals[payment.method] || 0, payment.amount);
  }

  return {
    invoiceCount,
    invoiceValue,
    collectedAmount,
    outstandingAmount,
    overdueAmount,
    collectionRate,
    paidCustomers: new Set(invoices.filter((i) => i.status === 'paid').map((i) => i.customerId)).size,
    unpaidCustomers: new Set(invoices.filter((i) => ['issued', 'overdue'].includes(i.status)).map((i) => i.customerId)).size,
    partialCustomers: new Set(invoices.filter((i) => i.status === 'partial').map((i) => i.customerId)).size,
    advanceCreditTotal: money(credits._sum.creditBalance || 0),
    paymentMethodTotals: methodTotals,
  };
}

export async function monthlySummary(period, dealerId = null) {
  const normalized = period || new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(normalized)) throw Object.assign(new Error('period must use YYYY-MM format'), { status: 400 });
  const where = { billingMonth: normalized, status: { not: 'void' }, ...(dealerId ? { dealerId: Number(dealerId) } : {}) };
  const invoices = await prisma.invoice.findMany({ where });
  const payments = await prisma.payment.findMany({ where: { status: 'succeeded', ...(dealerId ? { dealerId: Number(dealerId) } : {}), receivedAt: { gte: new Date(`${normalized}-01T00:00:00.000Z`), lt: new Date(Date.UTC(Number(normalized.slice(0, 4)), Number(normalized.slice(5, 7)), 1)) } } });
  const customerIds = [...new Set(invoices.map((item) => item.customerId))];
  const data = {
    totalCustomers: customerIds.length,
    activeCustomers: new Set(invoices.filter((item) => item.status === 'paid').map((item) => item.customerId)).size,
    suspendedCustomers: new Set(invoices.filter((item) => item.radiusSuspended).map((item) => item.customerId)).size,
    totalInvoices: invoices.length,
    paidInvoices: invoices.filter((item) => item.status === 'paid').length,
    overdueInvoices: invoices.filter((item) => item.status === 'overdue').length,
    totalBilledPkr: invoices.reduce((sum, item) => addMoney(sum, item.total), 0),
    totalCollectedPkr: payments.reduce((sum, item) => addMoney(sum, item.amount), 0),
    totalPendingPkr: invoices.reduce((sum, item) => addMoney(sum, item.balanceDue), 0),
    calculatedAt: new Date(),
  };
  const existing = await prisma.monthlySummary.findFirst({ where: { period: normalized, dealerId: dealerId ? Number(dealerId) : null } });
  return existing
    ? prisma.monthlySummary.update({ where: { id: existing.id }, data })
    : prisma.monthlySummary.create({ data: { period: normalized, dealerId: dealerId ? Number(dealerId) : null, ...data } });
}

export async function customerHistory(customerId) {
  const [invoices, payments, credits, notifications, actions] = await Promise.all([
    prisma.invoice.findMany({
      where: { customerId: Number(customerId) },
      include: { items: true },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.payment.findMany({
      where: { customerId: Number(customerId) },
      include: { transactions: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.creditLedger.findMany({
      where: { customerId: Number(customerId) },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.notificationLog.findMany({
      where: { customerId: Number(customerId) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.serviceAction.findMany({
      where: { customerId: Number(customerId) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);
  return { invoices, payments, credits, notifications, serviceActions: actions };
}
