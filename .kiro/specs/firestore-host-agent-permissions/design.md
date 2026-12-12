# Design Document

## Overview
Fix Firestore security rules and transaction logic to allow users to add themselves as hosts to SP/Agent agencies and SP/Agents to add agents to their agencies without 403 permission errors.

## Bug Details

The bug occurs when users attempt to add agents/hosts through the UI, resulting in Firestore 403 permission denied errors. Two primary flows are affected:

1. **User Self-Host Assignment**: When a regular user (accountType='USER') tries to add an SP or Agent as their agent through the "My Agent" view
2. **SP Add Agent**: When an SP tries to add another user as an agent to their agency

Both flows use Firestore transactions that write to multiple collections (`users`, `hostAssignments`, `agencyMembers`), and the security rules are rejecting these writes.

## Expected Behavior

Users should be able to:
1. Successfully add themselves as hosts to valid SP/Agent agencies
2. SPs should be able to successfully add users as agents to their agencies
3. All transactions should complete without permission errors when valid conditions are met

## Hypothesized Root Cause

After analyzing the code and Firestore rules, several potential issues were identified:

### 1. Firestore Security Rules Mismatch
- The `agencyMembers` create rule allows 'BD Agent' in account type check (`['SP', 'AGENT', 'BD Agent']`), but code validation (`isEligibleHostAgency`) only allows 'SP' or 'AGENT'
- `hostAssignments` create rule has strict key validation that may not match transaction document structure
- Timestamp validation (`incoming().createdAt == request.time`) may fail with `serverTimestamp()`

### 2. Transaction Document Structure
- Transactions may be creating documents with fields that don't exactly match rule expectations
- The `hasOnly()` validation in rules may be too restrictive for transaction-created documents

### 3. Permission Flow Issues
- The complex permission logic involving `getAfter()` for checking updated user documents may not work as expected in transactions
- Multiple conditions must all be true simultaneously, creating a fragile permission chain

## Fix Implementation

### Phase 1: Analyze Exact Error
First, we need to determine the exact rule that's failing by:
1. Adding better error logging to capture which rule/condition is failing
2. Testing with the Firestore emulator to see detailed rule failures
3. Examining the exact error message and stack trace

### Phase 2: Fix Firestore Rules
Based on the analysis, we'll update `firestore.rules`:

#### Fix 1: Update `hostAssignments` Create Rule
```javascript
// Current problematic rule
allow create: if isVerifiedUser() &&
  isValidId(hostUid) &&
  incoming().keys().hasAll(['hostUid', 'agencyUid', 'createdAt', 'updatedAt']) &&
  incoming().keys().hasOnly(['hostUid', 'agencyUid', 'memberType', 'createdAt', 'updatedAt']) &&
  // ... other conditions
```

**Proposed fix**: Make key validation more flexible for transactions:
```javascript
allow create: if isVerifiedUser() &&
  isValidId(hostUid) &&
  incoming().keys().hasAll(['hostUid', 'agencyUid']) &&
  incoming().hostUid == hostUid &&
  isValidId(incoming().agencyUid) &&
  // ... other conditions (relax key validation)
```

#### Fix 2: Align `agencyMembers` Rule with Code
```javascript
// Current rule allows BD Agent
get(/databases/$(database)/documents/users/$(incoming().superAgentUid)).data.accountType in ['SP', 'AGENT', 'BD Agent']

// Should match code validation
get(/databases/$(database)/documents/users/$(incoming().superAgentUid)).data.accountType in ['SP', 'AGENT']
```

#### Fix 3: Fix Timestamp Validation
```javascript
// Current strict validation
incoming().createdAt == request.time

// More flexible validation for serverTimestamp
incoming().createdAt is timestamp
```

### Phase 3: Update Code if Needed
If rule fixes aren't sufficient, we may need to:
1. Update transaction document structure to match rule expectations
2. Ensure all required fields are present with correct values
3. Align validation logic between code and rules

### Phase 4: Testing and Deployment
1. Test with Firestore emulator
2. Deploy updated rules to staging
3. Test complete user flows
4. Deploy to production

## Architecture

### Current Flow
1. **User adds themselves as host**: `MyAgentView.tsx` → `updateOwnProfile()` → transaction writes to `users/{uid}`, `hostAssignments/{uid}`, `agencyMembers/{agentUid}_{uid}`
2. **SP adds agent**: `SuperAgencyManagementView.tsx` → `addAgencyMemberDoc()` → transaction writes to `users/{uid}`, `hostAssignments/{uid}`, `agencyMembers/{spUid}_{uid}`

### Security Rule Issues to Fix

#### Issue 1: `hostAssignments` Create Rule
```javascript
// Current rule requires exact key match
incoming().keys().hasOnly(['hostUid', 'agencyUid', 'memberType', 'createdAt', 'updatedAt'])
```
**Problem**: The code may include additional fields or the `memberType` field may not be properly validated.

#### Issue 2: `agencyMembers` Create Rule for User Self-Assignment
```javascript
// Allows BD Agent but code doesn't
get(/databases/$(database)/documents/users/$(incoming().superAgentUid)).data.accountType in ['SP', 'AGENT', 'BD Agent']
```
**Problem**: Mismatch between rule allowance and code validation.

#### Issue 3: Timestamp Validation
```javascript
incoming().createdAt == request.time
incoming().updatedAt == request.time
```
**Problem**: `serverTimestamp()` may not equal `request.time` during transaction validation.

## Glossary

- **SP (Super Agent)**: A user with accountType='SP' who can manage agents and hosts
- **Agent**: A user with accountType='AGENT' who works under an SP and can manage hosts
- **BD Agent**: The main platform agent with accountType='BD Agent' and platformId='111112'
- **Host**: A user (accountType='USER') who is assigned to an SP or Agent agency
- **agencyMembers**: Collection tracking membership relationships (SP/Agent → Host/Agent)
- **hostAssignments**: Collection providing exclusive lock for host↔agency assignments
- **Firestore Rules**: Security rules defining read/write permissions for Firestore collections
- **Transaction**: Atomic operation that reads/writes multiple documents atomically
- **Batch Commit**: Firestore operation that writes multiple documents in a single request

## Components

### 1. Firestore Rules Fix (`firestore.rules`)
- Update `hostAssignments` create rule to be more permissive with document keys
- Align `agencyMembers` rule with code validation logic
- Fix timestamp validation for transactions

### 2. Code Validation Alignment
- Ensure `isEligibleHostAgency` matches security rule logic
- Verify transaction document structure matches rule expectations

### 3. Error Handling Enhancement
- Improve error messages for permission denied scenarios
- Add better logging for debugging Firestore rule failures

## Data Models

### No Changes Required
- Existing data models for `users`, `hostAssignments`, `agencyMembers` remain valid
- Schema validation functions in rules should be preserved

## Error Handling

### Current State
- Generic 403 permission denied errors
- Difficult to debug which rule is failing

### Improved State
- More specific error messages
- Better logging of rule failures
- User-friendly error messages in UI

## Testing Strategy

### 1. Unit Tests
- Test `isEligibleHostAgency` function alignment with security rules
- Test transaction document structure

### 2. Integration Tests
- Test complete "Add Agent / Host" flow
- Test permission scenarios:
  - User adding themselves as host
  - SP adding agent
  - Invalid attempts (already assigned, invalid agent type)

### 3. Security Rule Tests
- Deploy and test updated Firestore rules
- Verify all permission scenarios work correctly

## Correctness Properties

**Validates: Bugfix 2.1, 2.2**

### Property 1: User Self-Host Assignment Success
WHEN a verified user with accountType='USER' attempts to add a valid SP/Agent as their agent through the "My Agent" view, THEN the Firestore transaction shall succeed without permission errors.

**Validates: Bugfix 2.1**

### Property 2: SP Add Agent Success  
WHEN a verified SP user attempts to add a USER as an agent to their agency, THEN the Firestore transaction shall succeed without permission errors.

**Validates: Bugfix 2.2**

### Property 3: Permission Rule Consistency
The Firestore security rules shall allow exactly the operations that the frontend code attempts to perform for valid host/agent assignments, with no mismatch between rule logic and code validation.

**Validates: Bugfix 2.1, 2.2**

### Property 4: Invalid Assignment Prevention
WHEN a user attempts an invalid assignment (e.g., adding themselves, adding invalid agent type, adding already-assigned user), THEN the system shall prevent the assignment with appropriate error messages, not Firestore permission errors.

**Validates: Bugfix 3.1, 3.2, 3.3, 3.4**

## Implementation Plan

1. First, analyze the exact Firestore rule failure by examining error details
2. Update Firestore rules to fix identified issues
3. Deploy and test updated rules
4. If needed, update code to align with rule requirements
5. Test complete flow end-to-end
6. Deploy fix to production