import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canActorTransitionRole, isEligibleHostAgency } from './rolePolicy';

test('BD Agent can only promote USER -> SP and demote SP -> USER', () => {
  assert.deepEqual(
    canActorTransitionRole({
      isBdAgent: true,
      actorAccountType: 'BD Agent',
      actorUid: 'bd_1',
      targetUid: 'u_1',
      targetAccountType: 'USER',
      afterType: 'SP',
    }),
    { ok: true, action: 'PROMOTE' }
  );

  assert.deepEqual(
    canActorTransitionRole({
      isBdAgent: true,
      actorAccountType: 'BD Agent',
      actorUid: 'bd_1',
      targetUid: 'u_1',
      targetAccountType: 'SP',
      afterType: 'USER',
    }),
    { ok: true, action: 'DEMOTE' }
  );

  const toAgent = canActorTransitionRole({
    isBdAgent: true,
    actorAccountType: 'BD Agent',
    actorUid: 'bd_1',
    targetUid: 'u_1',
    targetAccountType: 'USER',
    afterType: 'AGENT',
  });
  assert.equal(toAgent.ok, false);

  const demoteAgent = canActorTransitionRole({
    isBdAgent: true,
    actorAccountType: 'BD Agent',
    actorUid: 'bd_1',
    targetUid: 'u_1',
    targetAccountType: 'AGENT',
    afterType: 'USER',
  });
  assert.equal(demoteAgent.ok, false);
});

test('SP can only promote USER -> AGENT and demote AGENT -> USER', () => {
  assert.deepEqual(
    canActorTransitionRole({
      isBdAgent: false,
      actorAccountType: 'SP',
      actorUid: 'sp_1',
      targetUid: 'u_1',
      targetAccountType: 'USER',
      afterType: 'AGENT',
    }),
    { ok: true, action: 'PROMOTE' }
  );

  assert.deepEqual(
    canActorTransitionRole({
      isBdAgent: false,
      actorAccountType: 'SP',
      actorUid: 'sp_1',
      targetUid: 'u_1',
      targetAccountType: 'AGENT',
      afterType: 'USER',
    }),
    { ok: true, action: 'DEMOTE' }
  );

  const toSp = canActorTransitionRole({
    isBdAgent: false,
    actorAccountType: 'SP',
    actorUid: 'sp_1',
    targetUid: 'u_1',
    targetAccountType: 'USER',
    afterType: 'SP',
  });
  assert.equal(toSp.ok, false);
});

test('isEligibleHostAgency allows SP and AGENT only', () => {
  assert.equal(isEligibleHostAgency('SP'), true);
  assert.equal(isEligibleHostAgency('AGENT'), true);
  assert.equal(isEligibleHostAgency('USER'), false);
  assert.equal(isEligibleHostAgency('BD Agent'), false);
  assert.equal(isEligibleHostAgency(undefined), false);
});
