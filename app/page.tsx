import Link from "next/link";
import Storefront from "./storefront";
import BrandLogo from "./components/brand-logo";
import { whatsappHref } from "../lib/whatsapp";
import { getStorefrontProducts } from "../lib/catalog";
import { getManagedCategories } from "../lib/categories";
import { getStorefrontSettings } from "../lib/storefront-settings";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ account_deleted?: string }> }) {
  const params = await searchParams;
  const [catalog, settings, categories] = await Promise.all([getStorefrontProducts(), getStorefrontSettings(), getManagedCategories()]);
  const products = catalog.filter((item) => item.status === "active");
  const product = products.find((item) => item.id === settings.featuredProductId) ?? products.find((item) => item.featured) ?? products[0];
  if (!product) {
    return <main className="checkout-shell checkout-success checkout-empty">
      <BrandLogo variant="stacked" className="checkout-success-brand" priority />
      <p className="kicker">The next drop</p>
      <h1>New pieces are on their way.</h1>
      <p>We’re getting the collection ready. Message Sana on WhatsApp to hear first.</p>
      <div className="checkout-success-actions"><a className="button button-dark" href={whatsappHref("Hi Sana, please let me know when the next drop is live.")} target="_blank" rel="noreferrer">Message Sana</a><Link className="text-link" href="/track-order">Track an order</Link></div>
    </main>;
  }
  return <Storefront product={product} products={products} categories={categories} settings={settings} accountDeleted={params.account_deleted === "1"} />;
}
