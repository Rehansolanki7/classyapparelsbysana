"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { photo } from "../../lib/photo";
import { useRouter } from "next/navigation";
import type { CatalogProduct } from "../../lib/catalog";
import type { ManagedCategory } from "../../lib/categories";
import type { StorefrontSettings } from "../../lib/storefront-settings";
import WhatsAppFloat from "../components/whatsapp-float";
import ShopHeader, { BagIcon } from "../components/shop-header";
import SizeSelect from "../components/size-select";
import { useOverlayDialog } from "../components/use-overlay-dialog";
import { whatsappHref } from "../../lib/whatsapp";
import { addBagQuantity, type BagItem, readStoredBag, writeStoredBag } from "../../lib/bag-storage";
import { inPriceBand, priceBands } from "../../lib/price-bands";
import { matchesCatalogQuery } from "../../lib/catalog-search";
import { hasAvailableSize, normalizeBaseColour } from "../../lib/mobile-shop";

function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export default function ShopClient({ products, categories, settings, initialQuery, initialCategorySlug, initialColour = "all", initialAvailability = "all", initialPriceBand = "all", initialSize = "all", initialSort = "featured", initialSingleColumn = false, initialBagOpen = false, initialFocusSearch = false }: { products: CatalogProduct[]; categories: ManagedCategory[]; settings: StorefrontSettings; initialQuery: string; initialCategorySlug: string; initialColour?: string; initialAvailability?: string; initialPriceBand?: string; initialSize?: string; initialSort?: string; initialSingleColumn?: boolean; initialBagOpen?: boolean; initialFocusSearch?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const validCategory = (slug: string) => categories.some((item) => item.slug === slug) ? slug : "all";
  const [category, setCategory] = useState(() => validCategory(initialCategorySlug));
  const [urlCategory, setUrlCategory] = useState(initialCategorySlug);
  const [urlQuery, setUrlQuery] = useState(initialQuery);
  const filterSignature = `${initialColour}|${initialAvailability}|${initialPriceBand}|${initialSize}|${initialSort}|${initialSingleColumn}`;
  const [urlFilterSignature, setUrlFilterSignature] = useState(filterSignature);
  // Back/forward or a fresh /shop?category= link changes the URL props; keep the other filters the shopper set.
  if (urlCategory !== initialCategorySlug) { setUrlCategory(initialCategorySlug); setCategory(validCategory(initialCategorySlug)); }
  if (urlQuery !== initialQuery) { setUrlQuery(initialQuery); setQuery(initialQuery); }
  const [colour, setColour] = useState(initialColour);
  const [availability, setAvailability] = useState(initialAvailability);
  const [priceBand, setPriceBand] = useState(initialPriceBand);
  const [sizeFilter, setSizeFilter] = useState(initialSize);
  const [sort, setSort] = useState(initialSort);
  const [singleColumn, setSingleColumn] = useState(initialSingleColumn);
  if (urlFilterSignature !== filterSignature) { setUrlFilterSignature(filterSignature); setColour(initialColour); setAvailability(initialAvailability); setPriceBand(initialPriceBand); setSizeFilter(initialSize); setSort(initialSort); setSingleColumn(initialSingleColumn); }
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [bag, setBag] = useState<BagItem[]>([]);
  const [bagOpen, setBagOpen] = useState(initialBagOpen);
  const searchRef = useRef<HTMLInputElement>(null);
  const [noticeId, setNoticeId] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const closeBag = useCallback(() => setBagOpen(false), []);
  const bagDialogRef = useOverlayDialog<HTMLElement>(bagOpen, closeBag);
  // Colours are typed in by hand ("BLACK", "Black", "black"), so list and match them ignoring case and Unicode styling.
  const colours = useMemo(() => [...new Set(products.map((product) => normalizeBaseColour(product.color)).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [products]);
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

  const updateShopUrl = useCallback((options: { search?: string; categoryOverride?: string; mode?: "push" | "replace" } = {}) => {
    const params = new URLSearchParams(window.location.search);
    const values: [string, string][] = [["q", query.trim()], ["category", (options.categoryOverride ?? category) === "all" ? "" : options.categoryOverride ?? category], ["colour", colour === "all" ? "" : colour], ["availability", availability === "all" ? "" : availability], ["price", priceBand === "all" ? "" : priceBand], ["size", sizeFilter === "all" ? "" : sizeFilter], ["sort", sort === "featured" ? "" : sort], ["view", singleColumn ? "single" : ""]];
    for (const [key, value] of values) value ? params.set(key, value) : params.delete(key);
    if (options.search !== undefined) options.search ? params.set("q", options.search) : params.delete("q");
    const href = `/shop${params.size ? `?${params.toString()}` : ""}`;
    if (href === window.location.pathname + window.location.search) return;
    if (options.mode === "push") router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  }, [query, category, colour, availability, priceBand, sizeFilter, sort, singleColumn, router]);
  useEffect(() => {
    const timer = window.setTimeout(() => updateShopUrl(), 80);
    return () => window.clearTimeout(timer);
  }, [updateShopUrl]);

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
    return `/products/${slug}?returnTo=${encodeURIComponent(returnTo)}`;
  }
  function rememberScroll() {
    try { sessionStorage.setItem("classy-shop-scroll", String(window.scrollY)); }
    catch { /* Filters remain in the URL when storage is unavailable. */ }
  }
  useEffect(() => { try { const y = Number(sessionStorage.getItem("classy-shop-scroll")); if (y > 0) { window.scrollTo(0, y); sessionStorage.removeItem("classy-shop-scroll"); } } catch { /* Native browser restoration remains available. */ } }, []);

  function clearFilters() {
    setQuery(""); setCategory("all"); setColour("all"); setAvailability("all"); setPriceBand("all"); setSizeFilter("all");
    searchRef.current?.focus();
  }

  function chooseCategory(slug: string) {
    setCategory(slug);
    updateShopUrl({ mode: "push", categoryOverride: slug });
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = readStoredBag();
        if (Array.isArray(stored)) {
          setBag(stored.slice(0, 10).flatMap((item) => {
            const product = products.find((candidate) => candidate.id === item.productId);
            const variant = product?.variants.find((candidate) => candidate.active && candidate.stock > 0 && candidate.size === item.size);
            if (!product || !variant) return [];
            return [{ productId: product.id, size: variant.size, quantity: Math.max(1, Math.min(5, variant.stock, Math.floor(Number(item.quantity) || 1))) }];
          }));
        }
      } catch { /* A blocked or corrupt store should not make the shop unusable. */ }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [products]);

  useEffect(() => {
    if (hydrated) writeStoredBag(bag);
  }, [bag, hydrated]);

  useEffect(() => {
    if (initialFocusSearch) searchRef.current?.focus();
  }, [initialFocusSearch]);

  useEffect(() => {
    document.body.classList.toggle("no-scroll", bagOpen);
    return () => document.body.classList.remove("no-scroll");
  }, [bagOpen]);

  const bagLines = useMemo(() => bag.flatMap((item, index) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    const variant = product?.variants.find((candidate) => candidate.size === item.size);
    return product && variant ? [{ item, product, variant, index }] : [];
  }), [bag, products]);
  const bagCount = bagLines.reduce((sum, line) => sum + line.item.quantity, 0);
  const bagSubtotal = bagLines.reduce((sum, line) => sum + line.product.price * line.item.quantity, 0);
  const checkoutHref = `/checkout?cart=${encodeURIComponent(JSON.stringify(bag))}`;

  function saveBag(next: BagItem[]) {
    writeStoredBag(next);
    return next;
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
    const next = result.items;
    saveBag(next);
    setBag(next);
    setNoticeId(result.reason === "quantity-limit" ? `${product.id}:quantity-limit` : "");
    setBagOpen(true);
  }

  function changeQuantity(index: number, quantity: number) {
    const next = bag.flatMap((item, itemIndex) => {
      if (itemIndex !== index) return [item];
      if (quantity <= 0) return [];
      const product = products.find((candidate) => candidate.id === item.productId);
      const stock = product?.variants.find((variant) => variant.size === item.size)?.stock ?? 1;
      return [{ ...item, quantity: Math.min(quantity, stock, 5) }];
    });
    saveBag(next);
    setBag(next);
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
        <div className="shop-filter-options" id="shop-filter-options"><select aria-label="Filter by colour" value={colour} onChange={(event) => setColour(event.target.value)}><option value="all">All colours</option>{colours.map((item) => <option key={item} value={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</option>)}</select><select aria-label="Filter by availability" value={availability} onChange={(event) => setAvailability(event.target.value)}><option value="all">Any stock</option><option value="in_stock">In stock</option><option value="sold_out">Sold out</option></select><select aria-label="Filter by price" value={priceBand} onChange={(event) => setPriceBand(event.target.value)}><option value="all">Any price</option>{bands.map((band) => <option key={band.id} value={band.id}>{band.label}</option>)}</select><select aria-label="Filter by available size" value={sizeFilter} onChange={(event) => setSizeFilter(event.target.value)}><option value="all">Any size</option>{sizes.map((size) => <option key={size} value={size}>Size {size}</option>)}</select><select aria-label="Sort products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="name">Name: A to Z</option></select><button type="button" className="shop-view-toggle" aria-pressed={singleColumn} onClick={() => setSingleColumn((value) => !value)}>{singleColumn ? "Two columns" : "One column"}</button></div>
        <div className="shop-filter-summary"><span role="status" aria-live="polite">{visible.length} piece{visible.length === 1 ? "" : "s"}</span>{hasFilters && <button type="button" onClick={clearFilters}>Clear all</button>}</div>
        {hasFilters && <div className="shop-filter-chips" aria-label="Selected filters">{query.trim() && <button type="button" onClick={() => setQuery("")}>“{query.trim()}” ×</button>}{category !== "all" && <button type="button" onClick={() => chooseCategory("all")}>{selectedCategory?.name ?? category} ×</button>}{colour !== "all" && <button type="button" onClick={() => setColour("all")}>{colour.charAt(0).toUpperCase() + colour.slice(1)} ×</button>}{sizeFilter !== "all" && <button type="button" onClick={() => setSizeFilter("all")}>Size {sizeFilter} ×</button>}{availability !== "all" && <button type="button" onClick={() => setAvailability("all")}>{availability === "in_stock" ? "In stock" : "Sold out"} ×</button>}{priceBand !== "all" && <button type="button" onClick={() => setPriceBand("all")}>{bands.find((band) => band.id === priceBand)?.label} ×</button>}</div>}
      </div>
      {visible.length ? <section className={`shop-grid${singleColumn ? " shop-grid-single" : ""}`}>{visible.map((product) => {
        const stock = product.variants.filter((variant) => variant.active).reduce((sum, variant) => sum + variant.stock, 0);
        const sizes = product.variants.filter((variant) => variant.active && variant.stock > 0);
        const canBuy = product.hasSizes ? sizes.length > 0 : product.variants.some((variant) => variant.active && variant.stock > 0);
        return <article className="shop-card" key={product.id}><Link href={productHref(product.slug)} onClick={rememberScroll} className="shop-card-image" tabIndex={-1} aria-hidden="true"><img {...photo(product.images[0], singleColumn ? "detail" : "card")} alt={product.name} loading="lazy" decoding="async" />{stock <= 3 && <span>{stock === 0 ? "Sold out" : `Only ${stock} left`}</span>}</Link><div><p>{[product.category, product.color].filter(Boolean).join(" · ") || "Sana edit"}</p><h2><Link href={productHref(product.slug)} onClick={rememberScroll}>{product.name}</Link></h2><div className="shop-price"><strong>{money(product.price)}</strong>{product.compareAt > product.price && <del>{money(product.compareAt)}</del>}</div><p className="card-sizes">{product.hasSizes ? (sizes.map((variant) => variant.size).join(" · ") || "Restocking soon") : "Free-size · no size needed"}</p><div className="shop-quick-add">{product.hasSizes ? <label><span className="sr-only">Choose size for {product.name}</span><SizeSelect value={selectedSizes[product.id] ?? ""} options={sizes} onChange={(size) => { setSelectedSizes((current) => ({ ...current, [product.id]: size })); setNoticeId(""); }} label={`Choose size for ${product.name}`} disabled={!sizes.length || !hydrated} /></label> : <span className="no-size-quick-add">No size needed</span>}<button onClick={() => addToBag(product)} disabled={!canBuy || !hydrated}>Add to bag<span className="sr-only">: {product.name}</span></button></div>{noticeId === product.id && <p className="quick-add-notice" role="alert">{product.hasSizes ? "Choose a size first." : "This piece is sold out."}</p>}{noticeId === `${product.id}:bag-full` && <p className="quick-add-notice" role="alert">Your bag is full (10 different pieces). Remove a piece before adding another.</p>}{noticeId === `${product.id}:quantity-limit` && <p className="quick-add-notice" role="status">You already have the maximum available quantity of this size in your bag.</p>}</div></article>;
      })}</section> : <div className="shop-empty"><h2>{selectedCategory && !query.trim() && colour === "all" && availability === "all" && priceBand === "all" ? `No pieces in ${selectedCategory.name} yet.` : "No pieces match those filters."}</h2><button className="text-link" onClick={clearFilters}>Clear all filters</button></div>}
      <section className="shop-help"><div><p className="kicker">Not sure about fit?</p><h2>Sana can help you choose.</h2></div><p>Send your usual size or measurements on WhatsApp. We’ll compare them with the garment before you order.</p><a className="button button-dark" href={whatsappHref(whatsappMessage)} target="_blank" rel="noreferrer">Ask on WhatsApp</a></section>
      <footer className="shop-footer"><span>© 2026 Classy Apparels by Sana</span><div><Link href="/account">My orders</Link><Link href="/track-order">Track order</Link><Link href="/policies">Shipping · Exchanges · Privacy</Link></div></footer>

      <WhatsAppFloat message={whatsappMessage} />
      </div>

      <button type="button" className={`overlay ${bagOpen ? "show" : ""}`} onClick={closeBag} aria-label="Close bag" tabIndex={bagOpen ? 0 : -1} />
      <aside ref={bagDialogRef} id="shop-bag" className={`side-panel cart-panel shop-cart-panel ${bagOpen ? "open" : ""}`} aria-hidden={!bagOpen} aria-labelledby="shop-bag-title" aria-modal="true" inert={!bagOpen} role="dialog" tabIndex={-1}>
        <div className="panel-header"><span id="shop-bag-title">Your bag · {bagCount}</span><button className="icon-button" onClick={closeBag} aria-label="Close bag">×</button></div>
        {!bagLines.length ? <div className="empty-cart"><BagIcon /><h2>Your bag is waiting</h2><p>Choose a size and add a piece from the Sana edit.</p><button className="button button-dark" onClick={closeBag}>Continue shopping</button></div> : <div className="cart-content"><div className="shop-bag-items">{bagLines.map(({ item, product, index }) => <div className="shop-bag-item" key={`${item.productId}-${item.size}`}><img {...photo(product.images[0], "thumb")} alt="" loading="lazy" decoding="async" /><div><strong>{product.name}</strong><span>Size {item.size}</span><small>{money(product.price * item.quantity)}</small><div className="quantity-control"><button onClick={() => changeQuantity(index, item.quantity - 1)} aria-label="Decrease quantity">−</button><span>{item.quantity}</span><button onClick={() => changeQuantity(index, item.quantity + 1)} aria-label="Increase quantity">+</button></div></div><button className="bag-remove" onClick={() => changeQuantity(index, 0)} aria-label={`Remove ${product.name}`}>×</button></div>)}</div><div className="cart-summary"><div><span>Subtotal</span><strong>{money(bagSubtotal)}</strong></div><small>Shipping is calculated from your delivery address at checkout and added before payment.</small></div><a href={checkoutHref} className="button button-dark checkout-button">Secure checkout <span>→</span></a><p className="secure-line">Protected checkout · UPI · Cards</p></div>}
      </aside>
    </main>
  );
}
