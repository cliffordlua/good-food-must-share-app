/**
 * Security test suite specification for Good Food Must Share Firestore rules.
 * Covers the 12 adversarial payloads in security_spec.md against
 * Dishes, Orders, KitchenSettings, and Admins collections.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Overselling beyond remainingPortions',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Negative quantity stock inflation',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Unit price tampering',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Total cents arithmetic mismatch',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Ordering an unpublished draft dish',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Decrementing dish stock without atomic order document',
    collection: 'dishes',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Shadow field injection on order create',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Non-admin listing customer orders PII',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Unverified email spoof creating dish',
    collection: 'dishes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Public reading unpublished dish',
    collection: 'dishes',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized document ID poisoning',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Non-admin mutating order fulfillment status',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
] as const;
