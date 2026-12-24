"use client";

import { useEffect, useRef } from "react";

type PaidOrderAlert = { id: string; orderNumber: string; customerName: string; amountLabel: string };
type LowStockAlert = { id: string; name: string; stock: number };

type Props = {
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  paidOrders: PaidOrderAlert[];
  lowStock: LowStockAlert[];
  // Each returns true when the admin actually moved to that screen, so the panel closes only then.
  onViewPaidOrders: () => boolean;
  onViewProduct: (productId: string) => boolean;
};

export default function AdminNotificationsPanel({ count, open, onOpenChange, paidOrders, lowStock, onViewPaidOrders, onViewProduct }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) onOpenChange(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onOpenChange(false);
      bellRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, onOpenChange]);

  // The item's own button is removed on navigation, so focus goes back to the bell rather than the page body.
  function leaveFor(action: () => boolean) {
    if (!action()) return;
    onOpenChange(false);
    bellRef.current?.focus();
  }

  // Say what each number counts, so the bell is understandable without opening it.
  const orderPart = paidOrders.length ? `${paidOrders.length} ${paidOrders.length === 1 ? "order" : "orders"} to pack` : "";
  const stockPart = lowStock.length ? `${lowStock.length} low on stock` : "";
  const summary = [orderPart, stockPart].filter(Boolean).join(" · ");
  const bellLabel = count ? `Notifications: ${summary}` : "Notifications: nothing to pack or restock";

  return (
    <div className="admin-notification-wrap" ref={wrapRef}>
      <button ref={bellRef} type="button" className={`admin-notification-button${count ? " has-notifications" : ""}`} onClick={() => onOpenChange(!open)} aria-label={bellLabel} title={bellLabel} aria-expanded={open} aria-controls="admin-notification-panel">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
        {count > 0 && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}
      </button>
      {/* Always rendered so aria-controls always points at an element; hidden when closed. */}
      <div id="admin-notification-panel" className="admin-notification-panel" role="region" aria-labelledby="admin-notification-heading" hidden={!open}>
        <div className="admin-notification-heading"><strong id="admin-notification-heading">Notifications</strong><small>{count ? `${count} need action` : "All clear"}</small></div>
        {paidOrders.length > 0 && <div className="admin-notification-group"><p>Orders to pack</p>{paidOrders.map((order) => <button type="button" className="admin-notification-item" key={order.id} onClick={() => leaveFor(onViewPaidOrders)}><span className="admin-notification-icon payment">✓</span><span><strong>{order.orderNumber}</strong><small>Payment received from {order.customerName} · {order.amountLabel}</small></span></button>)}</div>}
        {lowStock.length > 0 && <div className="admin-notification-group"><p>Low on stock</p>{lowStock.map((item) => <button type="button" className="admin-notification-item" key={item.id} onClick={() => leaveFor(() => onViewProduct(item.id))}><span className="admin-notification-icon stock">!</span><span><strong>{item.name}</strong><small>{item.stock === 0 ? "Out of stock" : `${item.stock} left`} · Restock needed</small></span></button>)}</div>}
        {count === 0 && <p className="admin-notification-empty">Nothing to pack or restock right now.</p>}
        {count > 0 && <p className="admin-notification-note">Orders leave this list once packing starts. Stock items leave once they are restocked.</p>}
      </div>
    </div>
  );
}
