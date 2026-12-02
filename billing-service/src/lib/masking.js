export function maskEmail(email) {
  if (!email || !email.includes('@')) return email || null;
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return '***';
  return `${digits.slice(0, 2)}${'*'.repeat(Math.max(digits.length - 4, 2))}${digits.slice(-2)}`;
}

export function maskProviderRef(ref) {
  if (!ref) return null;
  const s = String(ref);
  if (s.length <= 8) return `${s.slice(0, 2)}****${s.slice(-2)}`;
  return `${s.slice(0, 4)}-****-${s.slice(-4)}`;
}

export function actorFromHeaders(req) {
  return {
    actorId: req.headers['x-actor-id'] || null,
    actorRole: req.headers['x-actor-role'] || null,
    actorCities: String(req.headers['x-actor-cities'] || '')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean),
    actorDealerId: req.headers['x-actor-dealer-id'] ? Number(req.headers['x-actor-dealer-id']) : null,
    actorDealerIds: String(req.headers['x-actor-dealer-ids'] || '').split(',').map((id) => Number(id)).filter(Boolean),
    actorBranchIds: String(req.headers['x-actor-branch-ids'] || '').split(',').map((id) => Number(id)).filter(Boolean),
  };
}

export function applyRoleMasking(payload, role) {
  if (role !== 'manager') return payload;
  if (Array.isArray(payload)) return payload.map((item) => applyRoleMasking(item, role));
  if (!payload || typeof payload !== 'object') return payload;

  const next = { ...payload };
  if ('email' in next) next.email = maskEmail(next.email);
  if ('phone' in next) next.phone = maskPhone(next.phone);
  if ('providerReference' in next) next.providerReference = maskProviderRef(next.providerReference);
  if ('destinationMasked' in next && next.email) next.destinationMasked = maskEmail(next.email);
  if (next.customer) next.customer = applyRoleMasking(next.customer, role);
  if (next.profile) next.profile = applyRoleMasking(next.profile, role);
  if (next.items) next.items = next.items.map((item) => {
    const copy = { ...item };
    delete copy.metadataJson;
    return copy;
  });
  if (next.transactions) {
    next.transactions = next.transactions.map((tx) => ({
      id: tx.id,
      eventType: tx.eventType,
      provider: tx.provider,
      providerReference: maskProviderRef(tx.providerReference),
      signatureVerified: tx.signatureVerified,
      createdAt: tx.createdAt,
    }));
  }
  delete next.ipAddress;
  delete next.notes;
  delete next.safeRequestJson;
  delete next.safeResponseJson;
  delete next.lastError;
  return next;
}
