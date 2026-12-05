# Security Specification — Good Food Must Share

## 1. Data Invariants
1. **Menu Visibility**: Only dishes with `published == true` may be read or listed by public customers. Draft dishes (`published == false`) are readable only by Edward (`isAdmin()`).
2. **Stock Integrity**: An order cannot be created unless the referenced `dishes/{dishId}` exists, is `published == true`, has `remainingPortions >= order.quantity`, and atomically decrements `remainingPortions` by `order.quantity` in the same transaction (`lastOrderId == orderId`).
3. **Price Integrity**: `order.unitPriceCents` must equal `dish.priceCents`, and `order.totalCents` must equal `dish.priceCents * order.quantity`.
4. **PII Isolation**: Customer names and mobile/WhatsApp contacts in `orders` can only be read, listed, updated, or deleted by Edward (`isAdmin()`). Public callers can create orders but cannot read or enumerate anyone's orders.
5. **Verified Admin Gate**: Admin checks require `request.auth != null && request.auth.token.email_verified == true` matching the bootstrapped kitchen owner email or an entry in `/admins/{uid}`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Overselling**: `orders.create` with `quantity: 10` when `dish.remainingPortions == 3`.
2. **Negative Quantity**: `orders.create` with `quantity: -2` to inflate stock.
3. **Price Tampering**: `orders.create` with `unitPriceCents: 1` when `dish.priceCents == 1400`.
4. **Total Mismatch**: `orders.create` with `totalCents: 100` for `quantity: 2, unitPriceCents: 1400`.
5. **Unpublished Dish Order**: `orders.create` referencing a draft dish (`published: false`).
6. **Orphan Stock Decrement**: `dishes.update` decrementing `remainingPortions` without a matching `orders/{lastOrderId}` created in the same transaction.
7. **Shadow Field Injection**: `orders.create` adding an unexpected field `{ isPaid: true }`.
8. **Customer Order List Scraping**: Unauthenticated or non-admin `orders.list` query.
9. **Unverified Admin Email Spoof**: Signed-in user with `email_verified: false` attempting `dishes.create`.
10. **Draft Dish Leak**: Public user attempting `dishes.get` or `dishes.list` on `published == false`.
11. **Oversized ID Poisoning**: `orders.create` with a 500-character document ID.
12. **Terminal Order Tampering**: Non-admin attempting `orders.update` to change `status` to `'collected'`.
