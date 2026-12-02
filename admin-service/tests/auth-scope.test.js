import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPermission, scopedCities, scopedDealerIds, scopedBranchIds } from '../src/middleware/auth.js';

test('managers are restricted to their assigned cities', () => {
  assert.deepEqual(scopedCities({ role: 'manager', cities: ['Karachi'] }), ['Karachi']);
  assert.deepEqual(scopedBranchIds({ role: 'manager', allowedBranchIds: [4] }), [4]);
  assert.deepEqual(scopedBranchIds({ role: 'admin', allowedBranchIds: [4] }), []);
});

test('admins and super admins are not location restricted', () => {
  assert.deepEqual(scopedCities({ role: 'admin', cities: ['Karachi'] }), []);
  assert.deepEqual(scopedCities({ role: 'super_admin', cities: [] }), []);
});

test('role permissions separate billing collection from billing job management', () => {
  const finance = { role: 'finance', permissions: [] };
  assert.equal(hasPermission(finance, 'billing', 'collect'), true);
  assert.equal(hasPermission(finance, 'billing', 'manage'), false);
  assert.equal(hasPermission({ role: 'super_admin', permissions: [] }, 'system_config', 'update'), true);
  assert.equal(hasPermission({ role: 'admin', permissions: [] }, 'system_config', 'update'), false);
});

test('dealer staff are restricted to their assigned dealer', () => {
  assert.deepEqual(scopedDealerIds({ role: 'dealer_admin', dealerId: 7, allowedDealerIds: [] }), [7]);
  assert.deepEqual(scopedDealerIds({ role: 'admin', dealerId: null, allowedDealerIds: [2, 3] }), [2, 3]);
});

test('explicit permission override wins over role defaults', () => {
  const user = { role: 'manager', permissions: [{ resource: 'billing', action: 'read', isGranted: false }] };
  assert.equal(hasPermission(user, 'billing', 'read'), false);
});

test('branch manager sessions require one branch and one active city assignment', async () => {
  const { hasStaffScope } = await import('../src/modules/auth/auth.service.js');
  const manager = {
    role: 'manager', dealerId: 3, allowedBranchIds: [9],
    locations: [{ location: { city: 'Karachi', isActive: true } }],
  };
  assert.equal(hasStaffScope(manager), true);
  assert.equal(hasStaffScope({ ...manager, allowedBranchIds: [9, 10] }), false);
  assert.equal(hasStaffScope({ ...manager, locations: [{ location: { city: 'Karachi', isActive: false } }] }), false);
  assert.equal(hasStaffScope({ role: 'dealer_owner', dealerId: null }), false);
});

test('direct managers require their active location’s WANCOM branch', async () => {
  const { hasStaffScope } = await import('../src/modules/auth/auth.service.js');
  const branch = { id: 9, dealerId: null, city: 'Islamabad', isActive: true };
  const location = { city: 'Islamabad', isActive: true, branch };
  const manager = { role: 'manager', dealerId: null, allowedBranchIds: [9], locations: [{ location }] };
  assert.equal(hasStaffScope(manager), true);
  assert.equal(hasStaffScope({ ...manager, allowedBranchIds: [8] }), false);
  assert.equal(hasStaffScope({ ...manager, locations: [{ location: { ...location, branch: { ...branch, isActive: false } } }] }), false);
});
