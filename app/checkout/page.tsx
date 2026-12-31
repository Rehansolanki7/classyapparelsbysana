import type { Metadata } from "next";
import { and, desc, eq } from "drizzle-orm";
import CheckoutClient, { type CheckoutSelection } from "./checkout-client";
import { getDb } from "../../db";
import { addresses, orders } from "../../db/schema";
import { getStorefrontProducts } from "../../lib/catalog";
import { currentUser } from "../../lib/auth";
import Link from "next/link";
import BrandLogo from "../components/brand-logo";
import { ORDER_NUMBER_PATTERN } from "../../lib/order-number";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Secure checkout",
  description: "Complete your Classy Apparels order securely.",
  robots: { index: false, follow: false },
};

function requestedCart(value: string | undefined): CheckoutSelection[] {
  if (!value || value.length > 5000) return [];
  try {
    const parsed = JSON.parse(value) as Array<{ productId?: unknown; size?: unknown; quantity?: unknown }>;
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 10).flatMap((item) => {
      if (typeof item.productId !== "string" || typeof item.size !== "string") return [];
      const quantity = Math.max(1, Math.min(5, Math.floor(Number(item.quantity) || 1)));
      return [{ productId: item.productId.slice(0, 100), size: item.size.slice(0, 20), quantity }];
    });
  } catch {
    return [];
  }
}

function cartNeedsReview(value: string | undefined, products: Awaited<ReturnType<typeof getStorefrontProducts>>) {
  if (!value || value.length > 5000) return false;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return true;
    if (parsed.length > 10) return true;
    return parsed.some((entry: unknown) => {
      if (!entry || typeof entry !== "object") return true;
      const item = entry as { productId?: unknown; size?: unknown; quantity?: unknown };
      if (typeof item.productId !== "string" || typeof item.size !== "string") return true;
      const product = products.find((candidate) => candidate.id === item.productId);
      const variant = product?.variants.find((candidate) => candidate.active && candidate.size === item.size);
      const quantity = Number(item.quantity);
      return !variant || variant.stock <= 0 || !Number.isFinite(quantity) || quantity < 1 || quantity > Math.min(5, variant.stock);
    });
  } catch { return true; }
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string; size?: string; qty?: string; cart?: string; pending?: string }>;
}) {
  const params = await searchParams;
  const productIds = params.cart ? requestedCart(params.cart).map(item => item.productId) : params.product ? [params.product] : [];
  const [catalog, user] = await Promise.all([getStorefrontProducts([...new Set(productIds)]), currentUser()]);
  const products = catalog.filter((product) => product.status === "active");
  let savedAddresses: Array<{ id: string; label: string; recipientName: string; phone: string; addressLine1: string; addressLine2: string; city: string; state: string; countryCode: string; postalCode: string; isDefault: boolean }> = [];
  if (user && !user.adminAuthenticated) {
    try {
      savedAddresses = await getDb().select().from(addresses).where(eq(addresses.userId, user.id)).orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
    } catch {
      // Checkout remains available if the optional address-book migration has
      // not reached a deployment yet.
    }
  }
  const selections: CheckoutSelection[] = [];

  for (const request of requestedCart(params.cart)) {
    const product = products.find((item) => item.id === request.productId);
    const variant = product?.variants.find((item) => item.active && item.stock > 0 && item.size === request.size);
    if (!product || !variant) continue;
    selections.push({ productId: product.id, size: variant.size, quantity: Math.min(request.quantity, variant.stock, 5) });
  }

  // A direct "Buy now" link must name one in-stock size. An empty, malformed
  // or no-longer-available cart must stay empty; silently choosing a product
  // or size risks charging for the wrong piece.
  if (!selections.length && !params.cart && params.product) {
    const product = products.find((item) => item.id === params.product);
    const variant = product?.variants.find((item) => item.active && item.stock > 0 && item.size === params.size);
    if (product && variant) {
      const requestedQuantity = Math.max(1, Math.min(5, Number.parseInt(params.qty ?? "1", 10) || 1));
      selections.push({ productId: product.id, size: variant.size, quantity: Math.min(requestedQuantity, variant.stock) });
    }
  }

  const initialCustomer = user && !user.adminAuthenticated ? { name: user.name, email: user.email } : undefined;
  const pending = typeof params.pending === "string" && ORDER_NUMBER_PATTERN.test(params.pending.toUpperCase())
    ? params.pending.toUpperCase() : undefined;
  if (pending && initialCustomer) {
    let order;
    try {
      [order] = await getDb().select({ status: orders.status, payment: orders.paymentStatus })
        .from(orders).where(and(eq(orders.email, initialCustomer.email), eq(orders.orderNumber, pending))).limit(1);
    } catch {
      return <main className="checkout-shell checkout-success">
        <h1>We couldn’t check your order yet.</h1>
        <p>Please check the status of {pending} before trying to pay again.</p>
        <Link className="button button-dark" href={`/track-order?order=${pending}`}>Track order</Link>
      </main>;
    }
    if (order) {
      const pendingOrderStatus = order.status === "refund_pending" || order.status === "refunded" ? "refund"
        : order.payment === "captured" ? "confirmed" : "pending";
      return <CheckoutClient products={[]} initialItems={[]} initialCustomer={initialCustomer} savedAddresses={savedAddresses}
        pendingOrderNumber={pending} pendingOrderStatus={pendingOrderStatus} />;
    }
    return <main className="checkout-shell checkout-success">
      <h1>We couldn’t find this order in your account.</h1>
      <p>Check the order number and the email used at checkout before trying to pay again.</p>
      <Link className="button button-dark" href="/account">View my orders</Link>
    </main>;
  }

  if (!selections.length && !pending) {
    return <main className="checkout-shell checkout-success checkout-empty">
      <BrandLogo variant="stacked" className="checkout-success-brand" priority />
      <p className="kicker">Your bag</p>
      <h1>Your bag is empty.</h1>
      <p>Choose a size and add a piece before entering delivery details. If an item sold out while you were browsing, the shop will show the latest availability.</p>
      <div className="checkout-success-actions"><Link className="button button-dark" href="/shop">Browse the shop</Link><Link className="text-link" href="/track-order">Track an order</Link></div>
    </main>;
  }

  if (!initialCustomer) {
    const query = new URLSearchParams();
    if (pending) query.set("pending", pending);
    if (params.cart) query.set("cart", params.cart);
    if (params.product) query.set("product", params.product);
    if (params.size) query.set("size", params.size);
    if (params.qty) query.set("qty", params.qty);
    const returnTo = `/checkout${query.size ? `?${query.toString()}` : ""}`;
    return <main className="checkout-shell checkout-success">
      <BrandLogo variant="stacked" className="checkout-success-brand" priority />
      <p className="kicker">Secure checkout</p>
      <h1>{pending ? "Sign in to check your order." : "Sign in before adding a delivery address."}</h1>
      <p>Create an account if you are new. This keeps your address, order history and payment confirmation safely linked to you.</p>
      <div className="checkout-success-actions">
        <Link className="button button-dark" href={`/login?return_to=${encodeURIComponent(returnTo)}`}>Sign in</Link>
        <Link className="text-link" href={`/login?mode=signup&return_to=${encodeURIComponent(returnTo)}`}>Create an account</Link>
        <Link className="text-link" href="/shop">Return to shop</Link>
      </div>
    </main>;
  }
  return <CheckoutClient products={products} initialItems={selections} initialCustomer={initialCustomer} savedAddresses={savedAddresses} fromBag={Boolean(params.cart)} initialReviewNeeded={Boolean(params.cart && cartNeedsReview(params.cart, products))} />;
}
