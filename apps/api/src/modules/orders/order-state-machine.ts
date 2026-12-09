/**
 * Order state machine.
 *
 * Defines valid OrderStatus transitions and enforces them centrally so no
 * handler can skip states or perform illegal transitions.
 */

export type OrderStatus =
  'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'

// Allowed transitions: map from current status → set of allowed next statuses.
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) {
    throw Object.assign(new Error(`Invalid order status transition: ${from} → ${to}`), {
      statusCode: 422,
    })
  }
}

export function isTerminal(status: OrderStatus): boolean {
  return status === 'cancelled' || status === 'refunded'
}
