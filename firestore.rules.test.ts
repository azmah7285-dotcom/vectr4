/**
 * VECTR Firestore Rules Security Test Specification
 * Covers positive owner flows and all 12 adversarial payloads from security_spec.md.
 */

export interface SecurityTestCase {
  id: string;
  description: string;
  actor: 'unauthenticated' | 'alice_verified' | 'alice_unverified' | 'bob_verified';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'allow' | 'deny';
}

export const SECURITY_TEST_CASES: SecurityTestCase[] = [
  {
    id: 'T01_anon_read_user',
    description: 'Unauthenticated user cannot read /users/alice',
    actor: 'unauthenticated',
    operation: 'get',
    path: '/users/alice',
    expected: 'deny',
  },
  {
    id: 'T02_cross_user_read',
    description: 'Bob cannot read Alice profile',
    actor: 'bob_verified',
    operation: 'get',
    path: '/users/alice',
    expected: 'deny',
  },
  {
    id: 'T03_list_users_denied',
    description: 'No user can list /users collection',
    actor: 'alice_verified',
    operation: 'list',
    path: '/users',
    expected: 'deny',
  },
  {
    id: 'T04_role_escalation_create',
    description: 'Alice cannot create profile with role=admin',
    actor: 'alice_verified',
    operation: 'create',
    path: '/users/alice',
    expected: 'deny',
  },
  {
    id: 'T05_shadow_role_update',
    description: 'Alice cannot mutate role or createdAt on update',
    actor: 'alice_verified',
    operation: 'update',
    path: '/users/alice',
    expected: 'deny',
  },
  {
    id: 'T06_unverified_write_denied',
    description: 'Unverified email user cannot create profile',
    actor: 'alice_unverified',
    operation: 'create',
    path: '/users/alice',
    expected: 'deny',
  },
  {
    id: 'T07_schema_pollution_denied',
    description: 'Extra unexpected keys in UserProfile are rejected',
    actor: 'alice_verified',
    operation: 'update',
    path: '/users/alice',
    expected: 'deny',
  },
  {
    id: 'T08_value_poisoning_denied',
    description: 'Out-of-bounds coins or oversized callsign are rejected',
    actor: 'alice_verified',
    operation: 'update',
    path: '/users/alice',
    expected: 'deny',
  },
  {
    id: 'T09_match_immutable',
    description: 'Completed match records cannot be modified after creation',
    actor: 'alice_verified',
    operation: 'update',
    path: '/users/alice/matches/match1',
    expected: 'deny',
  },
  {
    id: 'T10_orphan_leaderboard_denied',
    description: 'User without parent profile cannot publish leaderboard entry',
    actor: 'bob_verified',
    operation: 'create',
    path: '/leaderboard/bob',
    expected: 'deny',
  },
  {
    id: 'T11_cross_user_leaderboard_write',
    description: 'Bob cannot overwrite Alice leaderboard entry',
    actor: 'bob_verified',
    operation: 'update',
    path: '/leaderboard/alice',
    expected: 'deny',
  },
  {
    id: 'T12_valid_owner_profile_and_leaderboard',
    description: 'Verified Alice can manage own profile, append match, and update public leaderboard',
    actor: 'alice_verified',
    operation: 'create',
    path: '/users/alice',
    expected: 'allow',
  },
];
