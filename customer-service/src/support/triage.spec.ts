import { fallback, parseDecision } from './triage';

test('a structured model response can recommend a network visit', () => {
  expect(parseDecision(JSON.stringify({ category: 'Network Issue', action: 'Assign to Technician', reply: 'A cable is damaged.' })))
    .toMatchObject({ category: 'network', visit: true, assisted: true });
});

test('a billing issue cannot trigger field dispatch', () => {
  expect(parseDecision(JSON.stringify({ category: 'Billing/Pricing Issue', action: 'Assign to Technician', reply: 'Review the invoice.' })))
    .toMatchObject({ category: 'billing', visit: false });
});

test('invalid provider output is rejected and Roman Urdu network intake remains available', () => {
  expect(parseDecision('a plain text reply')).toBeNull();
  expect(parseDecision(JSON.stringify({ category: 'Unknown', action: 'Assign to Technician', reply: 'Visit.' }))).toBeNull();
  expect(fallback([{ role: 'user', content: 'Bhai net bohat slow hai' }]))
    .toMatchObject({ category: 'network', visit: false, assisted: false });
});
