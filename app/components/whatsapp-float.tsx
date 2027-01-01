"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { usePathname } from "next/navigation";
import { whatsappHref } from "../../lib/whatsapp";

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";
const CORNERS: Corner[] = ["top-left", "top-right", "bottom-left", "bottom-right"];
const CORNER_KEY = "classy-apparels-whatsapp-corner";
const DRAG_THRESHOLD = 6;

function nearestCorner(x: number, y: number): Corner {
  return `${y < window.innerHeight / 2 ? "top" : "bottom"}-${x < window.innerWidth / 2 ? "left" : "right"}` as Corner;
}

export default function WhatsAppFloat({ message }: { message?: string } = {}) {
  const pathname = usePathname();
  // Keep the payment experience focused on the secure checkout flow.
  if (pathname === "/checkout" || pathname.startsWith("/checkout/")) return null;
  // Owner tools should stay free of customer-facing overlays and accidental
  // external-navigation shortcuts while fulfilment work is in progress.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  // Product, shop and home pages provide a more useful contextual draft.
  if (!message && (pathname === "/" || pathname === "/shop" || pathname.startsWith("/products/"))) return null;

  // Keep drag state and overlap observers local to a visible bubble on this route.
  return <WhatsAppBubble key={pathname} draft={message || "Hi Sana, I found your website and would love help choosing an outfit."} />;
}

function WhatsAppBubble({ draft }: { draft: string }) {
  const [corner, setCorner] = useState<Corner>("bottom-right");
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const [obstructed, setObstructed] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const press = useRef<{ x: number; y: number; dragged: boolean } | null>(null);
  const justDragged = useRef(false);

  // The shopper can drag the bubble to any corner; it snaps to the nearest one and the choice is remembered.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(CORNER_KEY) as Corner | null;
        if (saved && CORNERS.includes(saved)) setCorner(saved);
      } catch { /* Default corner remains. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Pause overlap checks while dragging, then check once at the snapped position.
  const dragging = offset !== null;
  useEffect(() => {
    if (dragging) return;
    const checkOverlap = () => {
      const bubble = linkRef.current;
      if (!bubble) return;
      // Check the controls under the bubble, keeping scroll work independent of catalogue size.
      const { left, right, top, bottom } = bubble.getBoundingClientRect();
      const protectedArea = ".shop-controls, .shop-quick-add, .product-actions, .wishlist-button, .product-sticky-action, .size-options, .product-quantity, .restock-form, .product-page-thumbs, .product-zoom";
      const overlaps = [left + 1, (left + right) / 2, right - 1].some(x =>
        [top + 1, (top + bottom) / 2, bottom - 1].some(y =>
          document.elementsFromPoint(x, y).some(element => element.closest(protectedArea))
        )
      );
      setObstructed(overlaps);
    };
    let frame = 0;
    const scheduleCheck = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        checkOverlap();
      });
    };
    const observer = new ResizeObserver(scheduleCheck);
    document.querySelectorAll("main, .shop-controls, .product-page-copy").forEach(element => observer.observe(element));
    scheduleCheck();
    window.addEventListener("scroll", scheduleCheck, { passive: true });
    window.addEventListener("resize", scheduleCheck);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleCheck);
      window.removeEventListener("resize", scheduleCheck);
    };
  }, [corner, dragging]);

  function onPointerDown(event: ReactPointerEvent<HTMLAnchorElement>) {
    justDragged.current = false;
    press.current = { x: event.clientX, y: event.clientY, dragged: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLAnchorElement>) {
    const start = press.current;
    if (!start) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.dragged && Math.hypot(x, y) < DRAG_THRESHOLD) return;
    start.dragged = true;
    setOffset({ x, y });
  }

  function onPointerEnd() {
    const start = press.current;
    press.current = null;
    if (!start?.dragged) return;
    const rect = linkRef.current?.getBoundingClientRect();
    if (rect) {
      const next = nearestCorner(rect.left + rect.width / 2, rect.top + rect.height / 2);
      setCorner(next);
      try { window.localStorage.setItem(CORNER_KEY, next); } catch { /* Position is kept for this visit only. */ }
    }
    justDragged.current = true;
    setOffset(null);
  }

  return (
    <a
      ref={linkRef}
      className={`whatsapp-float corner-${corner}${offset ? " is-dragging" : ""}${obstructed ? " is-obstructed" : ""}`}
      style={offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined}
      href={whatsappHref(draft)}
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      target="_blank"
      rel="noreferrer"
      tabIndex={obstructed ? -1 : 0}
      aria-hidden={obstructed}
      aria-label="Chat with Sana on WhatsApp"
      title="Chat with Sana on WhatsApp (drag to move)"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClick={(event) => {
        // A drag should move the bubble, not open WhatsApp.
        if (justDragged.current) { event.preventDefault(); justDragged.current = false; }
      }}
    >
      <svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M27.2 4.7A15.5 15.5 0 0 0 2.8 23.4L.6 31.5l8.3-2.2a15.5 15.5 0 0 0 7.4 1.9h.1A15.5 15.5 0 0 0 27.2 4.7Zm-10.8 24a12.9 12.9 0 0 1-6.6-1.8l-.5-.3-4.9 1.3 1.3-4.8-.3-.5a13 13 0 1 1 11 6.1Zm7.1-9.7c-.4-.2-2.3-1.1-2.7-1.3-.4-.1-.6-.2-.9.2-.3.4-1 1.3-1.3 1.6-.2.3-.5.3-.9.1-2.3-1.1-3.8-2-5.3-4.6-.4-.7.4-.7 1.1-2.2.1-.3 0-.5-.1-.7l-1.2-2.9c-.3-.8-.7-.7-.9-.7h-.8c-.3 0-.7.1-1.1.5-.4.4-1.4 1.4-1.4 3.4s1.5 4 1.7 4.3c.2.3 2.9 4.4 7 6.2 2.6 1.1 3.6 1.2 4.9 1 1.5-.2 2.3-1.1 2.6-2.1.3-1 .3-1.9.2-2.1-.1-.2-.4-.3-.8-.5Z" /></svg>
    </a>
  );
}
