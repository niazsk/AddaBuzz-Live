import { AccountType } from '../types/app';

export type AgencyRoleTransitionResult =
  | { ok: true; action: 'PROMOTE' | 'DEMOTE' }
  | { ok: false; reason: string };

/**
 * Checks whether an actor (BD Agent or SP) is permitted to promote or demote
 * a target user between roles:
 * - BD Agent (platformId 111112): USER <-> SP only
 * - SP (Super Agent): USER <-> AGENT only
 */
export function canActorTransitionRole(params: {
  isBdAgent: boolean;
  actorAccountType: AccountType | undefined;
  actorUid: string;
  targetUid: string;
  targetAccountType: AccountType;
  afterType: 'USER' | 'AGENT' | 'SP';
}): AgencyRoleTransitionResult {
  const {
    isBdAgent,
    actorAccountType,
    actorUid,
    targetUid,
    targetAccountType,
    afterType,
  } = params;

  if (actorUid === targetUid) {
    return { ok: false, reason: 'You cannot promote or demote your own account.' };
  }

  if (targetAccountType === afterType) {
    return { ok: false, reason: `Account is already ${afterType}.` };
  }

  if (isBdAgent) {
    if (targetAccountType === 'USER' && afterType === 'SP') {
      return { ok: true, action: 'PROMOTE' };
    }
    if (targetAccountType === 'SP' && afterType === 'USER') {
      return { ok: true, action: 'DEMOTE' };
    }
    return {
      ok: false,
      reason: 'BD Agent can only promote a USER to SP or demote an SP to USER.',
    };
  }

  if (actorAccountType === 'SP') {
    if (targetAccountType === 'USER' && afterType === 'AGENT') {
      return { ok: true, action: 'PROMOTE' };
    }
    if (targetAccountType === 'AGENT' && afterType === 'USER') {
      return { ok: true, action: 'DEMOTE' };
    }
    return {
      ok: false,
      reason: 'SP can only promote a USER to Agent or demote an Agent to USER.',
    };
  }

  return {
    ok: false,
    reason: 'Only BD Agent or SP accounts can promote or demote users.',
  };
}

export function isEligibleHostAgency(accountType: AccountType | undefined): boolean {
  return accountType === 'SP' || accountType === 'AGENT';
}
