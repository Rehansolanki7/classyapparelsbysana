"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { photo } from "../../lib/photo";
import { useSearchParams } from "next/navigation";
import type { CatalogProduct } from "../../lib/catalog";
import type { ManagedCategory } from "../../lib/categories";
import type { StorefrontSettings } from "../../lib/storefront-settings";
import WhatsAppFloat from "../components/whatsapp-float";
import ShopHeader, { BagIcon } from "../components/shop-header";
import SizeSelect from "../components/size-select";
import { useOverlayDialog } from "../components/use-overlay-dialog";
import { whatsappHref } from "../../lib/whatsapp";
import BagLines from "../components/bag-lines";
import { addBagQuantity, bagForCatalog, type BagItem, readStoredBag, writeStoredBag, BAG_SAVE_ERROR } from "../../lib/bag-storage";
import { inPriceBand, priceBands } from "../../lib/price-bands";
import { matchesCatalogQuery } from "../../lib/catalog-search";
import { hasAvailableSize, normalizeBaseColour, shopColourFilter, shopProductHref } from "../../lib/mobile-shop";

function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export default function ShopClient({ products, categories, settings, initialBagOpen = false, initialFocusSearch = false }: { products: CatalogProduct[]; categories: ManagedCategory[]; settings: StorefrontSettings; initialBagOpen?: boolean; initialFocusSearch?: boolean }) {
  // Filter changes are local. Read the live query on Back instead of resetting
  // several controls from a server response for an earlier selection.
  const params = useSearchParams();
  const categorySlug = params.get("category");
  const category = categorySlug && categories.some((item) => item.slug === categorySlug) ? categorySlug : "all";
  const stockFilter = params.get("availability");
  const availability = stockFilter === "in_stock" || stockFilter === "sold_out" ? stockFilter : "all";
  const priceBand = params.get("price") || "all";
  const sizeFilter = params.get("size") || "all";
  const sort = params.get("sort") || "featured";
  const singleColumn = params.get("view") === "single";
  const urlQuery = (params.get("q") || "").slice(0, 100);
  const [query, setInput] = useState(urlQuery);
  const [lastQuery, setLastQuery] = useState(urlQuery);
  if (lastQuery !== urlQuery) { setLastQuery(urlQuery); setInput(urlQuery); }
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [bag, setBag] = useState<BagItem[]>([]);
  const [bagSaveError, setBagSaveError] = useState("");
  const [bagOpen, setBagOpen] = useState(initialBagOpen);
  const searchRef = useRef<HTMLInputElement>(null);
  const [noticeId, setNoticeId] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const closeBag = useCallback(() => setBagOpen(false), []);
  const bagDialogRef = useOverlayDialog<HTMLElement>(bagOpen, closeBag);
  // Colours are typed in by hand ("BLACK", "Black", "black"), so list and match them ignoring case and Unicode styling.
  const colours = useMemo(() => [...new Set(products.map((product) => normalizeBaseColour(product.color)).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [products]);
  const colour = shopColourFilter(params.get("colour"), colours);
  const sizes = useMemo(() => [...new Set(products.flatMap((product) => product.variants.filter((variant) => variant.active && variant.stock > 0).map((variant) => variant.size)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [products]);
  // Price options come from the real catalogue range, so the dropdown always matches what is on sale.
  const bands = useMemo(() => priceBands(products.map((product) => product.price)), [products]);
  const availableCategories = useMemo(() => categories.filter((category) => products.some((product) => product.categoryId === category.id)), [categories, products]);
  const visible = useMemo(() => products.filter((product) => {
    const matchesQuery = matchesCatalogQuery(product, query);
    const totalStock = product.variants.filter((variant) => variant.active).reduce((sum, variant) => sum + variant.stock, 0);
    const matchesColour = colour === "all" || normalizeBaseColour(product.color) === colour;
    const matchesCategory = category === "all" || product.categorySlug === category;
    const matchesAvailability = availability === "all" || (availability === "in_stock" ? totalStock > 0 : totalStock === 0);
    const band = bands.find((item) => item.id === priceBand);
    const matchesPrice = !band || inPriceBand(product.price, band);
    const matchesSize = sizeFilter === "all" || hasAvailableSize(product.variants, sizeFilter);
    return matchesQuery && matchesCategory && matchesColour && matchesAvailability && matchesPrice && matchesSize;
  }).sort((a, b) => sort === "price-low" ? a.price - b.price : sort === "price-high" ? b.price - a.price : sort === "name" ? a.name.localeCompare(b.name) : 0), [products, query, category, colour, availability, priceBand, sizeFilter, sort, bands]);
  const selectedCategory = availableCategories.find((item) => item.slug === category);
  const whatsappMessage = `Hi Sana, I’m browsing the Classy Apparels shop${selectedCategory ? ` in ${selectedCategory.name}` : ""}${query.trim() ? ` and looking for ${query.trim()}` : ""}${colour !== "all" ? ` in ${colour}` : ""}. Could you help me choose a piece?`;

  const filterCount = [colour, availability, priceBand, sizeFilter].filter((value) => value !== "all").length;
  const hasFilters = Boolean(query.trim()) || category !== "all" || filterCount > 0;

  function updateShopUrl(changes: Record<string, string>, push = false) {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const href = next.size ? `/shop?${next}` : "/shop";
    if (href === window.location.pathname + window.location.search) return;
    if (push) window.history.pushState(null, "", href);
    else window.history.replaceState(null, "", href);
  }
  function setQuery(value: string) {
    const q = value.slice(0, 100);
    setInput(q);
    updateShopUrl({ q });
  }

  function productHref(slug: string) {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("category", category);
    if (colour !== "all") params.set("colour", colour);
    if (availability !== "all") params.set("availability", availability);
    if (priceBand !== "all") params.set("price", priceBand);
    if (sizeFilter !== "all") params.set("size", sizeFilter);
    if (sort !== "featured") params.set("sort", sort);
    if (singleColumn) params.set("view", "single");
    const returnTo = `/shop${params.size ? `?${params.toString()}` : ""}`;
    return shopProductHref(slug, returnTo);
  }
  function rememberScroll() {
    try { sessionStorage.setItem("classy-shop-scroll", String(window.scrollY)); }
    catch { /* Filters remain in the URL when storage is unavailable. */ }
  }
  useEffect(() => { try { const y = Number(sessionStorage.getItem("classy-shop-scroll")); if (y > 0) { window.scrollTo(0, y); sessionStorage.removeItem("classy-shop-scroll"); } } catch { /* Native browser restoration remains available. */ } }, []);

  function clearFilters() {
    setInput("");
    updateShopUrl({ q: "", category: "", colour: "", availability: "", price: "", size: "" });
    searchRef.current?.focus();
  }

  function chooseCategory(slug: string) {
    updateShopUrl({ category: slug === "all" ? "" : slug }, true);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setBag(readStoredBag());
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (initialFocusSearch) searchRef.current?.focus();
  }, [initialFocusSearch]);

  useEffect(() => {
    document.body.classList.toggle("no-scroll", bagOpen);
    return () => document.body.classList.remove("no-scroll");
  }, [bagOpen]);

  const { lines, checkoutItems, bagSubtotal } = useMemo(() => bagForCatalog(bag, products), [bag, products]);
  const bagCount = checkoutItems.reduce((sum, item) => sum + item.quantity, 0);
  const checkoutHref = `/checkout?cart=${encodeURIComponent(JSON.stringify(checkoutItems))}`;

  function saveBag(next: BagItem[]) {
    if (!writeStoredBag(next)) return false;
    setBag(next);
    setBagSaveError("");
    return true;
  }

  function changeBag(next: BagItem[]) {
    if (!saveBag(next)) setBagSaveError(BAG_SAVE_ERROR);
  }

  function addToBag(product: CatalogProduct) {
    const size = product.hasSizes ? selectedSizes[product.id] ?? "" : product.variants.find((item) => item.active && item.stock > 0)?.size ?? "";
    const variant = product.variants.find((item) => item.size === size && item.active && item.stock > 0);
    if (!variant) {
      setNoticeId(product.id);
      return;
    }
    const result = addBagQuantity(bag, { productId: product.id, size, quantity: 1 }, variant.stock);
    if (!result.added) { setNoticeId(`${product.id}:${result.reason ?? "limit"}`); return; }
    if (!saveBag(result.items)) {
      setNoticeId(`${product.id}:storage-error`);
      return;
    }
    setNoticeId(result.reason === "quantity-limit" ? `${product.id}:quantity-limit` : "");
    setBagOpen(true);
  }

  return (
    <main className="shop-page">
      <div className="shop-content" inert={bagOpen || undefined} aria-hidden={bagOpen || undefined}>
      <div className="shop-announcement"><span>{settings.promotionText}</span><Link href={settings.promotionCtaHref}>{settings.promotionCtaLabel} →</Link></div>
      <ShopHeader bagCount={bagCount} bagOpen={bagOpen} onOpenBag={() => setBagOpen(true)} showSearch={false} helpHref={whatsappHref(whatsappMessage)} />
      <section className="shop-heading"><p className="kicker">The Sana edit</p><h1>Pieces worth<br /><em>making plans for.</em></h1><p>Small drops, honest phone photography and sizing help from a real person.</p></section>
      {availableCategories.length > 0 && <nav className="shop-category-filter" aria-label="Shop by category"><span>Shop by style</span><div><button type="button" className={category === "all" ? "active" : ""} aria-pressed={category === "all"} onClick={() => chooseCategory("all")}>All pieces</button>{availableCategories.map((item) => <button type="button" key={item.id} className={category === item.slug ? "active" : ""} aria-pressed={category === item.slug} onClick={() => chooseCategory(item.slug)}>{item.name}</button>)}</div></nav>}
      <div className={`shop-controls shop-controls-simple${filtersOpen ? " filters-open" : ""}`}>
        <label className="shop-search-label"><span>Search products</span><input type="search" id="shop-search" ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, colour or style" /></label>
        <button type="button" className="shop-filter-toggle" aria-expanded={filtersOpen} aria-controls="shop-filter-options" onClick={() => setFiltersOpen((open) => !open)}>Filters{filterCount > 0 ? ` (${filterCount})` : ""} <span aria-hidden="true">{filtersOpen ? "−" : "+"}</span></button>
        <div className="shop-filter-options" id="shop-filter-options"><select aria-label="Filter by colour" value={colour} onChange={(event) => updateShopUrl({ colour: event.target.value === "all" ? "" : event.target.value })}><option value="all">All colours</option>{colours.map((item) => <option key={item} value={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</option>)}</select><select aria-label="Filter by availability" value={availability} onChange={(event) => updateShopUrl({ availability: event.target.value === "all" ? "" : event.target.value })}><option value="all">Any stock</option><option value="in_stock">In stock</option><option value="sold_out">Sold out</option></select><select aria-label="Filter by price" value={priceBand} onChange={(event) => updateShopUrl({ price: event.target.value === "all" ? "" : event.target.value })}><option value="all">Any price</option>{bands.map((band) => <option key={band.id} value={band.id}>{band.label}</option>)}</select><select aria-label="Filter by available size" value={sizeFilter} onChange={(event) => updateShopUrl({ size: event.target.value === "all" ? "" : event.target.value })}><option value="all">Any size</option>{sizes.map((size) => <option key={size} value={size}>Size {size}</option>)}</select><select aria-label="Sort products" value={sort} onChange={(event) => updateShopUrl({ sort: event.target.value === "featured" ? "" : event.target.value })}><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name: A to Z</option></select><button type="button" className="shop-view-toggle" aria-pressed={singleColumn} onClick={() => updateShopUrl({ view: singleColumn ? "" : "single" })}>{singleColumn ? "Two columns" : "One column"}</button></div>
        <div className="shop-filter-summary"><span role="status" aria-live="polite">{visible.length} piece{visible.length === 1 ? "" : "s"}</span>{hasFilters && <button type="button" onClick={clearFilters}>Clear all</button>}</div>
        {hasFilters && <div className="shop-filter-chips" aria-label="Selected filters">{query.trim() && <button type="button" onClick={() => setQuery("")}>“{query.trim()}” ×</button>}{category !== "all" && <button type="button" onClick={() => chooseCategory("all")}>{selectedCategory?.name ?? category} ×</button>}{colour !== "all" && <button type="button" onClick={() => updateShopUrl({ colour: "" })}>{colour.charAt(0).toUpperCase() + colour.slice(1)} ×</button>}{sizeFilter !== "all" && <button type="button" onClick={() => updateShopUrl({ size: "" })}>Size {sizeFilter} ×</button>}{availability !== "all" && <button type="button" onClick={() => updateShopUrl({ availability: "" })}>{availability === "in_stock" ? "In stock" : "Sold out"} ×</button>}{priceBand !== "all" && <button type="button" onClick={() => updateShopUrl({ price: "" })}>{bands.find((band) => band.id === priceBand)?.label} ×</button>}</div>}
      </div>
      {visible.length ? <section className={`shop-grid${singleColumn ? " shop-grid-single" : ""}`}>{visible.map((product) => {
        const stock = product.variants.filter((variant) => variant.active).reduce((sum, variant) => sum + variant.stock, 0);
        const sizes = product.variants.filter((variant) => variant.active && variant.stock > 0);
        const canBuy = product.hasSizes ? sizes.length > 0 : product.variants.some((variant) => variant.active && variant.stock > 0);
        return <article className="shop-card" key={product.id}><Link href={productHref(product.slug)} onClick={rememberScroll} className="shop-card-image" tabIndex={-1} aria-hidden="true"><img {...photo(product.images[0], singleColumn ? "detail" : "card")} alt={product.name} loading="lazy" decoding="async" />{stock <= 3 && <span>{stock === 0 ? "Sold out" : `Only ${stock} left`}</span>}</Link><div><p>{[product.category, product.color].filter(Boolean).join(" · ") || "Sana edit"}</p><h2><Link href={productHref(product.slug)} onClick={rememberScroll}>{product.name}</Link></h2><div className="shop-price"><strong>{money(product.price)}</strong>{product.compareAt > product.price && <del>{money(product.compareAt)}</del>}</div><p className="card-sizes">{product.hasSizes ? (sizes.map((variant) => variant.size).join(" · ") || "Restocking soon") : "Free-size · no size needed"}</p><div className="shop-quick-add">{product.hasSizes ? <label><span className="sr-only">Choose size for {product.name}</span><SizeSelect value={selectedSizes[product.id] ?? ""} options={sizes} onChange={(size) => { setSelectedSizes((current) => ({ ...current, [product.id]: size })); setNoticeId(""); }} label={`Choose size for ${product.name}`} disabled={!sizes.length || !hydrated} /></label> : <span className="no-size-quick-add">No size needed</span>}<button onClick={() => addToBag(product)} disabled={!canBuy || !hydrated}>Add to bag<span className="sr-only">: {product.name}</span></button></div>{noticeId === product.id && <p className="quick-add-notice" role="alert">{product.hasSizes ? "Choose a size first." : "This piece is sold out."}</p>}{noticeId === `${product.id}:storage-error` && <p className="quick-add-notice" role="alert">{BAG_SAVE_ERROR}</p>}{noticeId === `${product.id}:bag-full` && <p className="quick-add-notice" role="alert">Your bag is full (10 different pieces). Remove a piece before adding another.</p>}{noticeId === `${product.id}:quantity-limit` && <p className="quick-add-notice" role="status">You already have the maximum available quantity of this size in your bag.</p>}</div></article>;
      })}</section> : <div className="shop-empty"><h2>{selectedCategory && !query.trim() && filterCount === 0 ? `No pieces in ${selectedCategory.name} yet.` : "No pieces match those filters."}</h2><button className="text-link" onClick={clearFilters}>Clear all filters</button></div>}
      <section className="shop-help"><div><p className="kicker">Not sure about fit?</p><h2>Sana can help you choose.</h2></div><p>Send your usual size or measurements on WhatsApp. We’ll compare them with the garment before you order.</p><a className="button button-dark" href={whatsappHref(whatsappMessage)} target="_blank" rel="noreferrer">Ask on WhatsApp</a></section>
      <footer className="shop-footer"><span>© 2026 Classy Apparels by Sana</span><div><Link href="/account">My orders</Link><Link href="/track-order">Track order</Link><Link href="/policies">Shipping · Exchanges · Privacy</Link></div></footer>

      <WhatsAppFloat message={whatsappMessage} />
      </div>

      <button type="button" className={`overlay ${bagOpen ? "show" : ""}`} onClick={closeBag} aria-label="Close bag" tabIndex={bagOpen ? 0 : -1} />
      <aside ref={bagDialogRef} id="shop-bag" className={`side-panel cart-panel shop-cart-panel ${bagOpen ? "open" : ""}`} aria-hidden={!bagOpen} aria-labelledby="shop-bag-title" aria-modal="true" inert={!bagOpen} role="dialog" tabIndex={-1}>
        <div className="panel-header"><span id="shop-bag-title">Your bag · {bagCount}{bag.length > 0 && !bagCount ? " available" : ""}</span><button className="icon-button" onClick={closeBag} aria-label="Close bag">×</button></div>
        {!bag.length ? <div className="empty-cart"><BagIcon /><h2>Your bag is waiting</h2><p>Choose a size and add a piece from the Sana edit.</p><button className="button button-dark" onClick={closeBag}>Continue shopping</button></div> : <div className="cart-content">{bagSaveError && <p className="quick-add-notice" role="alert">{bagSaveError}</p>}<BagLines lines={lines} onChange={changeBag} image={(product) => <img {...photo(product.images[0], "thumb")} alt="" loading="lazy" decoding="async" />} /><div className="cart-summary">{bagCount ? <><div><span>Subtotal</span><strong>{money(bagSubtotal)}</strong></div><small>Shipping is calculated from your delivery address at checkout and added before payment.</small></> : <p>Your saved pieces are currently unavailable.</p>}</div>{checkoutItems.length > 0 && <a href={checkoutHref} className="button button-dark checkout-button">Secure checkout <span>→</span></a>}<p className="secure-line">Protected checkout · UPI · Cards</p></div>}
      </aside>
    </main>
  );
}
