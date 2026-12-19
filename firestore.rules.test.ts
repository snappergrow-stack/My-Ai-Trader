/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Maps each adversarial payload from security_spec.md to its expected PERMISSION_DENIED gate.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Snapshot Read',
    operation: 'get',
    path: '/optionSnapshots/snap_1',
    auth: null,
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth != null',
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/optionSnapshots/snap_1',
    auth: { uid: 'user_1', email_verified: false },
    payload: { ownerId: 'user_1', symbol: 'NIFTY' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create',
    operation: 'create',
    path: '/optionSnapshots/snap_2',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: { ownerId: 'victim_uid', symbol: 'NIFTY' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidOptionSnapshot enforces data.ownerId == request.auth.uid',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    operation: 'create',
    path: '/tradePlans/plan_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: { ownerId: 'user_1', symbol: 'NIFTY', isAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidTradePlan enforces data.keys().hasOnly(...)',
  },
  {
    id: 5,
    name: 'Invalid Index Symbol',
    operation: 'create',
    path: '/optionSnapshots/snap_3',
    auth: { uid: 'user_1', email_verified: true },
    payload: { ownerId: 'user_1', symbol: 'RELIANCE' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "isValidSymbol restricts to ['NIFTY', 'BANKNIFTY', 'FINNIFTY']",
  },
  {
    id: 6,
    name: 'Unbounded Strikes Array (Denial of Wallet)',
    operation: 'create',
    path: '/optionSnapshots/snap_4',
    auth: { uid: 'user_1', email_verified: true },
    payload: { ownerId: 'user_1', strikes: Array.from({ length: 30 }, (_, i) => ({ strike: 24000 + i * 50 })) },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidOptionSnapshot enforces data.strikes.size() <= 25',
  },
  {
    id: 7,
    name: 'Client-Spoofed Timestamp',
    operation: 'create',
    path: '/optionSnapshots/snap_5',
    auth: { uid: 'user_1', email_verified: true },
    payload: { ownerId: 'user_1', capturedAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow create enforces incoming().capturedAt == request.time',
  },
  {
    id: 8,
    name: 'Historical Snapshot Tampering',
    operation: 'update',
    path: '/optionSnapshots/snap_1',
    auth: { uid: 'user_1', email_verified: true },
    payload: { scenarioNumber: 7 },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'optionSnapshots enforces allow update: if false',
  },
  {
    id: 9,
    name: 'Path ID Poisoning',
    operation: 'create',
    path: '/tradePlans/evil$id..123',
    auth: { uid: 'user_1', email_verified: true },
    payload: { ownerId: 'user_1' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "isValidId requires matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 10,
    name: 'Terminal State Violation',
    operation: 'update',
    path: '/tradePlans/plan_closed',
    auth: { uid: 'user_1', email_verified: true },
    payload: { status: 'active' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "tradePlans update blocks existing().status in ['target_hit', 'sl_hit', 'closed']",
  },
  {
    id: 11,
    name: 'Value Poisoning on Allowed Key',
    operation: 'update',
    path: '/tradePlans/plan_open',
    auth: { uid: 'user_1', email_verified: true },
    payload: { notes: 'x'.repeat(500) },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidTradePlan enforces data.notes is string && data.notes.size() <= 300',
  },
  {
    id: 12,
    name: 'Cross-User Query Scraping',
    operation: 'list',
    path: '/optionSnapshots',
    auth: { uid: 'attacker_uid', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow list enforces resource.data.ownerId == request.auth.uid',
  },
];
