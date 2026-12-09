# Delivery Extension Guide

This document describes the current delivery architecture, the design pattern for adding new providers, and the concrete steps required to integrate a new courier or rider-app system.

---

## Current State: ManualDeliveryProvider

The platform ships with a single delivery provider: `ManualDeliveryProvider`. In this mode, fulfillment staff manually advance a shipment through its lifecycle via the staff API.

### Staff API Endpoint

```
PATCH /api/staff/orders/:orderId/shipment
```

Request body:

```json
{
  "status": "picked_up",
  "trackingNumber": "TRK-00123",
  "note": "Handed to rider at 2:30 PM"
}
```

Staff members call this endpoint from the admin panel or any internal tool. No automated courier integration is involved.

### Shipment Model

The `Shipment` record is created when an order moves to the `confirmed` state. Fields:

| Field             | Type           | Description                                                                                 |
| ----------------- | -------------- | ------------------------------------------------------------------------------------------- |
| `id`              | UUID           | Primary key.                                                                                |
| `orderId`         | UUID (FK)      | The order this shipment belongs to.                                                         |
| `providerKey`     | string         | Identifies the delivery provider. `manual` by default.                                      |
| `status`          | enum           | Current shipment status (see statuses below).                                               |
| `trackingNumber`  | string \| null | Courier-issued or internally assigned tracking reference.                                   |
| `assignedRiderId` | UUID \| null   | FK to `User` with role `rider`. Null when unassigned or when a third-party courier is used. |
| `statusHistory`   | JSONB array    | Ordered list of status transitions (see shape below).                                       |
| `createdAt`       | timestamp      | Record creation time.                                                                       |
| `updatedAt`       | timestamp      | Last modification time.                                                                     |

**Shipment statuses:**

- `pending` — created, awaiting assignment.
- `assigned` — a rider or courier has been assigned.
- `picked_up` — package collected from the merchant.
- `in_transit` — en route to the customer.
- `delivered` — successfully delivered.
- `failed` — delivery attempted but unsuccessful.
- `cancelled` — shipment cancelled before delivery.

**Status history entry shape (JSONB):**

```json
{
  "status": "picked_up",
  "timestamp": "2026-12-09T10:30:00.000Z",
  "actor": {
    "type": "staff",
    "id": "usr_abc123",
    "name": "Hasan"
  },
  "note": "Collected from warehouse B"
}
```

The `actor.type` field will be one of `staff`, `rider`, `system`, or `courier_webhook` as more providers are added.

---

## Future: Rider App Integration

Riders are a user type (`role: "rider"`) in the `User` table. The rider app (mobile or web) authenticates via the existing JWT flow, then interacts with shipment endpoints scoped to their assignments.

**Planned endpoints (not yet implemented):**

```
GET  /api/rider/shipments            — list shipments assigned to the authenticated rider
GET  /api/rider/shipments/:id        — get a single shipment
PATCH /api/rider/shipments/:id/status — update status (picked_up, in_transit, delivered, failed)
POST /api/rider/shipments/:id/location — push a GPS location update
```

When a rider updates status via the app, the status history entry will carry `actor.type: "rider"` and the rider's user ID.

The `ManualDeliveryProvider` does not need to change for this integration. Rider app updates route through the same `updateStatus` method on the provider, with a different actor context.

---

## Future: Third-Party Courier Integration

Third-party couriers (e.g. Pathao, Lalamove, Steadfast, Pandago) expose REST or webhook APIs. Integrating them means:

1. Implementing `DeliveryProvider` for the courier.
2. Registering it in the `DeliveryProviderRegistry`.
3. Exposing a webhook endpoint that receives status push notifications from the courier and calls `updateStatus` internally.

---

## Design Pattern: DeliveryProvider Interface

All delivery integrations implement the same interface. This keeps the order-processing core agnostic of any specific courier.

### Interface Definition

```typescript
// apps/api/src/modules/delivery/delivery-provider.interface.ts

export interface CreateShipmentInput {
  orderId: string
  tenantId: string
  recipientName: string
  recipientPhone: string
  deliveryAddress: string
  items: Array<{ name: string; quantity: number; weight?: number }>
  codAmount?: number // Cash on delivery amount, if applicable
  metadata?: Record<string, unknown>
}

export interface ShipmentResult {
  providerShipmentId: string // Courier's internal ID for the shipment
  trackingNumber: string | null
  estimatedDelivery?: Date
  metadata?: Record<string, unknown>
}

export interface StatusUpdate {
  status: ShipmentStatus
  trackingNumber?: string
  note?: string
  actor: {
    type: 'staff' | 'rider' | 'system' | 'courier_webhook'
    id?: string
    name?: string
  }
}

export interface DeliveryProvider {
  readonly providerKey: string

  /**
   * Called when an order is confirmed and ready for dispatch.
   * For third-party couriers, this typically calls the courier's create-order API.
   * For ManualDeliveryProvider, this is a no-op that returns a pending shipment.
   */
  createShipment(input: CreateShipmentInput): Promise<ShipmentResult>

  /**
   * Update the status of an existing shipment.
   * Called by staff, rider app, or an inbound courier webhook.
   */
  updateStatus(shipmentId: string, update: StatusUpdate): Promise<void>

  /**
   * Fetch the latest status from the courier's API.
   * Used for polling when the courier does not support webhooks.
   * Return null if the provider does not support polling.
   */
  getStatus(shipmentId: string): Promise<StatusUpdate | null>

  /**
   * Cancel the shipment.
   * For ManualDeliveryProvider, this marks the shipment cancelled locally.
   * For third-party couriers, this calls the courier's cancel API.
   */
  cancelShipment(shipmentId: string, reason?: string): Promise<void>
}
```

### Provider Registry (Factory)

```typescript
// apps/api/src/modules/delivery/delivery-provider.registry.ts

import { DeliveryProvider } from './delivery-provider.interface'

export class DeliveryProviderRegistry {
  private providers = new Map<string, DeliveryProvider>()

  register(provider: DeliveryProvider): void {
    this.providers.set(provider.providerKey, provider)
  }

  get(providerKey: string): DeliveryProvider {
    const provider = this.providers.get(providerKey)
    if (!provider) {
      throw new Error(`No DeliveryProvider registered for key: "${providerKey}"`)
    }
    return provider
  }
}

// Singleton instance, populated during app bootstrap
export const deliveryRegistry = new DeliveryProviderRegistry()
```

The registry is populated once at startup in the application bootstrap file. The `providerKey` stored on the `Shipment` record determines which provider is used for all subsequent operations on that shipment.

---

## How to Add a New Provider

### Step 1: Implement the Interface

Create a new file:

```
apps/api/src/modules/delivery/providers/{provider-name}.provider.ts
```

Example skeleton for a Pathao integration:

```typescript
import {
  DeliveryProvider,
  CreateShipmentInput,
  ShipmentResult,
  StatusUpdate,
} from '../delivery-provider.interface'

export class PathaoDeliveryProvider implements DeliveryProvider {
  readonly providerKey = 'pathao'

  constructor(
    private readonly apiBaseUrl: string,
    private readonly clientId: string,
    private readonly clientSecret: string,
  ) {}

  async createShipment(input: CreateShipmentInput): Promise<ShipmentResult> {
    // Call Pathao create-order API
    // Map input fields to Pathao's request schema
    // Return providerShipmentId and trackingNumber from the response
  }

  async updateStatus(shipmentId: string, update: StatusUpdate): Promise<void> {
    // For Pathao, inbound status changes arrive via webhook (see Step 4)
    // This method handles manual overrides by staff
    // Update the Shipment record in the database
  }

  async getStatus(shipmentId: string): Promise<StatusUpdate | null> {
    // Optionally poll Pathao's tracking API
    // Return null if webhooks are the preferred mechanism
    return null
  }

  async cancelShipment(shipmentId: string, reason?: string): Promise<void> {
    // Call Pathao cancel-order API
  }
}
```

### Step 2: Register the Provider at Bootstrap

In the application bootstrap file, instantiate and register the new provider:

```typescript
// apps/api/src/app.ts (or bootstrap.ts)

import { deliveryRegistry } from './modules/delivery/delivery-provider.registry'
import { ManualDeliveryProvider } from './modules/delivery/providers/manual.provider'
import { PathaoDeliveryProvider } from './modules/delivery/providers/pathao.provider'

deliveryRegistry.register(new ManualDeliveryProvider())

if (process.env.PATHAO_CLIENT_ID) {
  deliveryRegistry.register(
    new PathaoDeliveryProvider(
      process.env.PATHAO_API_BASE_URL!,
      process.env.PATHAO_CLIENT_ID!,
      process.env.PATHAO_CLIENT_SECRET!,
    ),
  )
}
```

Conditionally registering based on the presence of credentials ensures the provider is only active when configured.

### Step 3: Add providerKey to the Shipment Record

When creating a new shipment, the order service selects a provider. For tenant-configurable providers, store the preferred `providerKey` on the `Tenant` or `TenantSettings` table. When creating a shipment:

```typescript
const provider = deliveryRegistry.get(tenant.settings.deliveryProviderKey ?? 'manual')
const result = await provider.createShipment(input)

await db.shipment.create({
  data: {
    orderId,
    providerKey: provider.providerKey, // stored for future lookups
    trackingNumber: result.trackingNumber,
    status: 'pending',
    statusHistory: [],
  },
})
```

### Step 4: Add a Webhook Endpoint (for push-based couriers)

Create a route that receives status push notifications from the courier:

```
POST /api/webhooks/delivery/{providerKey}
```

The webhook handler should:

1. Verify the request signature using the courier's signing secret.
2. Parse the status payload and map it to the internal `StatusUpdate` shape.
3. Look up the `Shipment` by `providerShipmentId` or `trackingNumber`.
4. Call `provider.updateStatus(shipmentId, update)`.

### Step 5: Add Environment Variables

Add the new provider's credentials to your `.env` / Secrets Manager secret:

```env
PATHAO_API_BASE_URL=https://api-hermes.pathao.com
PATHAO_CLIENT_ID=your-client-id
PATHAO_CLIENT_SECRET=your-client-secret
PATHAO_WEBHOOK_SECRET=your-webhook-signing-secret
```

Document the new variables in the env var table of the deployment guide.

---

## Key Files to Modify When Adding a New Provider

| File                                                           | Change Required                                                                                                                                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/modules/delivery/delivery-provider.interface.ts` | Extend the interface if the new provider needs additional contract methods.                                                                                                                 |
| `apps/api/src/modules/delivery/delivery-provider.registry.ts`  | No changes needed; the registry is generic.                                                                                                                                                 |
| `apps/api/src/modules/delivery/providers/{name}.provider.ts`   | Create this file. Implement all four interface methods.                                                                                                                                     |
| `apps/api/src/app.ts` (or bootstrap)                           | Import and register the new provider instance.                                                                                                                                              |
| `apps/api/src/modules/delivery/delivery.routes.ts`             | Add the webhook route for the new provider if push-based.                                                                                                                                   |
| `apps/api/src/modules/delivery/delivery.service.ts`            | No changes needed if the service uses the registry. Modify only if adding provider-specific business logic.                                                                                 |
| `apps/api/prisma/schema.prisma`                                | No schema changes required. `providerKey` is already a plain string field. Add a new migration only if you add provider-specific tables (e.g. a `PathaoOrder` table for extended metadata). |
| `.env` / Secrets Manager                                       | Add the new provider's credential variables.                                                                                                                                                |
| `infra/docs/azure-mvp-deployment.md` (and `aws-migration.md`)  | Document the new env vars.                                                                                                                                                                  |
| `apps/admin/src/...`                                           | Update the admin panel delivery settings UI if tenants can select providers.                                                                                                                |

---

## Summary of Extension Checklist

When adding a new delivery provider, complete the following in order:

- Implement `DeliveryProvider` interface in a new provider file.
- Write unit tests for `createShipment`, `updateStatus`, and `cancelShipment`.
- Register the provider in app bootstrap (behind an env var guard).
- Add a webhook route and signature verification if the courier is push-based.
- Add env vars to the deployment docs and Secrets Manager.
- Update the admin panel to allow tenant-level provider selection if applicable.
- Perform an end-to-end test on staging: place an order, confirm, verify shipment creation, simulate a webhook, verify status history.
