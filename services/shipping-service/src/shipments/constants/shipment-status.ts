// The 5 shipment statuses, in the only order they may happen (forward only).
export enum ShipmentStatus {
  CREATED = 'CREATED',
  PACKED = 'PACKED',
  IN_TRANSIT = 'IN_TRANSIT',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  DELIVERED = 'DELIVERED',
}

export const SHIPMENT_STATUSES = Object.values(ShipmentStatus) as ShipmentStatus[];

// Transition map: for each status, the ONE status that may come next.
// DELIVERED has no next status (the shipment is finished).
export const NEXT_STATUS: Partial<Record<ShipmentStatus, ShipmentStatus>> = {
  [ShipmentStatus.CREATED]: ShipmentStatus.PACKED,
  [ShipmentStatus.PACKED]: ShipmentStatus.IN_TRANSIT,
  [ShipmentStatus.IN_TRANSIT]: ShipmentStatus.OUT_FOR_DELIVERY,
  [ShipmentStatus.OUT_FOR_DELIVERY]: ShipmentStatus.DELIVERED,
};

// Which shipment statuses must also update the order in order-service (contract C9).
export const ORDER_STATUS_FOR: Partial<Record<ShipmentStatus, 'SHIPPED' | 'DELIVERED'>> = {
  [ShipmentStatus.IN_TRANSIT]: 'SHIPPED',
  [ShipmentStatus.DELIVERED]: 'DELIVERED',
};
