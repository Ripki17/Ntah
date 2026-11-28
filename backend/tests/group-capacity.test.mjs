import test from 'node:test';
import assert from 'node:assert/strict';
import capacity from '../lib/group-capacity.js';

const { MAX_GROUP_MEMBERS, planGroupMemberAdditions } = capacity;

test('group membership cap is 1,500 including the owner', () => {
  assert.equal(MAX_GROUP_MEMBERS, 1500);
  const plan = planGroupMemberAdditions(['owner'], Array.from({ length: 1499 }, (_, i) => `u${i}`));
  assert.equal(plan.exceedsLimit, false);
  assert.equal(plan.additions.length, 1499);
  assert.equal(plan.remainingSlots, 1499);
});

test('duplicate members do not consume slots and overflow is rejected', () => {
  const existing = ['owner', 'u1'];
  const duplicatePlan = planGroupMemberAdditions(existing, ['u1', 'u2', 'u2'], 3);
  assert.deepEqual(duplicatePlan.additions, ['u2']);
  assert.equal(duplicatePlan.exceedsLimit, false);
  const overflowPlan = planGroupMemberAdditions(existing, ['u2', 'u3'], 3);
  assert.equal(overflowPlan.exceedsLimit, true);
  assert.equal(overflowPlan.remainingSlots, 1);
});
