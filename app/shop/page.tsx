import type { Metadata } from "next";
import { getStorefrontProducts } from "../../lib/catalog";
import { getManagedCategories } from "../../lib/categories";
import { getStorefrontSettings } from "../../lib/storefront-settings";
import ShopClient from "./shop-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop all",
  description: "Discover the latest boutique drops from Classy Apparels by Sana.",
};

export default async function ShopPage({ searchParams }: { searchParams: Promise<{ q?: string; bag?: string; category?: string; focus?: string; colour?: string; availability?: string; price?: string; size?: string; sort?: string; view?: string }> }) {
  const params = await searchParams;
  const [catalog, settings, categories] = await Promise.all([getStorefrontProducts(), getStorefrontSettings(), getManagedCategories()]);
  const products = catalog.filter((product) => product.status === "active");
  return <ShopClient products={products} categories={categories} settings={settings} initialQuery={(params.q ?? "").slice(0, 100)} initialCategorySlug={(params.category ?? "").slice(0, 100)} initialColour={params.colour ?? "all"} initialAvailability={params.availability ?? "all"} initialPriceBand={params.price ?? "all"} initialSize={params.size ?? "all"} initialSort={params.sort ?? "featured"} initialSingleColumn={params.view === "single"} initialBagOpen={params.bag === "open"} initialFocusSearch={params.focus === "search"} />;
}
