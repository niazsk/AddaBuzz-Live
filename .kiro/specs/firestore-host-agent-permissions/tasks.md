# Task Plan

## 1. Analyze Firestore Permission Error
- [ ] 1.1 Add detailed error logging to capture which Firestore rule/condition is failing
  - _Validates: Bugfix 2.1, 2.2_
- [ ] 1.2 Examine error logs from production to identify exact failure point
  - _Validates: Bugfix 1.1, 1.2_
- [ ] 1.3 Set up Firestore emulator for local testing of security rules
  - _Validates: Bugfix 2.1, 2.2_

## 2. Fix Firestore Security Rules
- [ ] 2.1 Update `hostAssignments` create rule to relax key validation
  - _Validates: Bugfix 2.1, 2.2_
- [ ] 2.2 Align `agencyMembers` create rule with code validation (`isEligibleHostAgency`)
  - _Validates: Bugfix 2.1, 2.2_
- [ ] 2.3 Fix timestamp validation for `serverTimestamp()` compatibility
  - _Validates: Bugfix 2.1, 2.2_
- [ ] 2.4 Test updated rules with Firestore emulator
  - _Validates: Bugfix 2.1, 2.2_

## 3. Update Code if Needed
- [ ]* 3.1 Update transaction document structure to match rule expectations (if rules fix isn't sufficient)
  - _Validates: Bugfix 2.1, 2.2_
- [ ]* 3.2 Ensure all required fields are present with correct values in transactions
  - _Validates: Bugfix 2.1, 2.2_
- [ ]* 3.3 Align validation logic between code and security rules
  - _Validates: Bugfix 2.1, 2.2_

## 4. Testing and Validation
- [ ] 4.1 Test "Add Agent / Host" flow for user self-host assignment
  - _Validates: Bugfix 2.1_
- [ ] 4.2 Test "Add Agent" flow for SP adding agents
  - _Validates: Bugfix 2.2_
- [ ] 4.3 Test invalid assignment scenarios (already assigned, invalid agent type, self-assignment)
  - _Validates: Bugfix 3.1, 3.2, 3.3, 3.4_
- [ ] 4.4 Deploy updated rules to staging environment for testing
  - _Validates: Bugfix 2.1, 2.2_

## 5. Deployment
- [ ] 5.1 Deploy fixed Firestore rules to production
  - _Validates: Bugfix 2.1, 2.2_
- [ ] 5.2 Monitor for permission errors after deployment
  - _Validates: Bugfix 2.1, 2.2_
- [ ] 5.3 Verify all host/agent assignment flows work correctly
  - _Validates: Bugfix 2.1, 2.2_

## Task Dependency Graph

```json
{
"waves": [
  { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
  { "id": 1, "tasks": ["2.1", "2.2", "2.3"] },
  { "id": 2, "tasks": ["2.4"] },
  { "id": 3, "tasks": ["3.1", "3.2", "3.3"] },
  { "id": 4, "tasks": ["4.1", "4.2", "4.3"] },
  { "id": 5, "tasks": ["4.4"] },
  { "id": 6, "tasks": ["5.1", "5.2", "5.3"] }
]
}
```