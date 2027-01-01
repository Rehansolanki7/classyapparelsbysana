"use client";

import { useOverlayDialog } from "../../components/use-overlay-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { photo } from "../../../lib/photo";
import { useRouter } from "next/navigation";
import type { CatalogProduct } from "../../../lib/catalog";
import { readJsonResponse } from "../../../lib/http";
import WhatsAppFloat from "../../components/whatsapp-float";
import ShopHeader from "../../components/shop-header";
import { whatsappHref } from "../../../lib/whatsapp";
import { addBagQuantity, type BagItem, readStoredBag, writeStoredBag } from "../../../lib/bag-storage";
import { describeSections } from "../../../lib/product-description";
import { galleryImageIndex, gallerySwipeStep, safeShopReturnTo } from "../../../lib/mobile-shop";

function money(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export default function ProductDetail({ product, returnTo }: { product: CatalogProduct; returnTo?: string }) {
  const router = useRouter();
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [size, setSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [showGuide, setShowGuide] = useState(false);
  const [saved, setSaved] = useState(false);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const [wishlistNotice, setWishlistNotice] = useState("");
  const [restockEmail, setRestockEmail] = useState("");
  const [restockResult, setRestockResult] = useState<{ size: string; message: string } | null>(null);
  const [restockBusy, setRestockBusy] = useState(false);
  const [bagNotice, setBagNotice] = useState("");
  const [bagCount, setBagCount] = useState(0);
  const sizeGroupRef = useRef<HTMLDivElement>(null);
  const mainActionRef = useRef<HTMLDivElement>(null);
  const [stickyAction, setStickyAction] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const closeZoom = useCallback(() => setZoomOpen(false), []);
  const zoomRef = useOverlayDialog<HTMLDivElement>(zoomOpen, closeZoom);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const availableVariants = product.variants.filter((variant) => variant.active && variant.stock > 0);
  const defaultVariant = availableVariants[0] ?? product.variants.find((variant) => variant.active);
  const effectiveSize = product.hasSizes ? size : defaultVariant?.size ?? "";
  const restockNotice = restockResult?.size === effectiveSize ? restockResult.message : "";
  const selectedStock = product.variants.find((variant) => variant.active && variant.size === effectiveSize)?.stock ?? 0;
  const images = product.images.length ? product.images : ["/products/sea-mist-01.webp"];
  const image = galleryImageIndex(images, selectedPhoto);
  const sizingUnclear = product.hasSizes && /free[ -]*size|one size fits/i.test(`${product.description} ${product.eyebrow}`);
  const canBuy = Boolean(effectiveSize) && selectedStock > 0;
  const maxQuantity = Math.max(1, Math.min(5, selectedStock));
  const fabric = product.fabric.trim().toLowerCase() === "confirm in admin" ? "" : product.fabric;
  const whatsappMessage = `Hi Sana, I’m interested in the ${product.name}${product.color ? ` in ${product.color}` : ""}${product.hasSizes && size ? `, size ${size}` : ""}${quantity > 1 ? `, quantity ${quantity}` : ""}. Could you help me with sizing and availability?`;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setBagCount(readStoredBag().reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)); } catch { setBagCount(0); }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const action = mainActionRef.current;
    if (!action || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setStickyAction(!entry.isIntersecting), { threshold: 0.1 });
    observer.observe(action);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let active = true;
    fetch("/api/wishlist")
      .then((response) => response.ok ? response.json() as Promise<{ productIds?: string[] }> : null)
      .then((result) => {
        if (active && result?.productIds) setSaved(result.productIds.includes(product.id));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [product.id]);
  async function toggleWishlist() {
    if (wishlistBusy) return;
    setWishlistBusy(true);
    setWishlistNotice("");
    try {
      const response = await fetch("/api/wishlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: product.id }) });
      if (response.status === 401) { router.push(`/login?return_to=${encodeURIComponent(`/products/${product.slug}`)}`); return; }
      const result = (await response.json()) as { saved?: boolean; error?: string };
      if (response.ok) setSaved(Boolean(result.saved));
      else setWishlistNotice(result.error || "We could not update your wishlist.");
    } catch {
      setWishlistNotice("We could not update your wishlist. Please try again.");
    } finally {
      setWishlistBusy(false);
    }
  }
  // Same bag as the shop drawer (shared storage), so a piece added here shows up there.
  function addToBag() {
    const variant = product.variants.find((item) => item.size === effectiveSize && item.active && item.stock > 0);
    if (!variant) return;
    let stored: BagItem[] = [];
    try { stored = readStoredBag(); } catch { stored = []; }
    const result = addBagQuantity(stored, { productId: product.id, size: variant.size, quantity }, variant.stock);
    if (!result.added) {
      setBagNotice(result.reason === "bag-full" ? "Your bag is full (10 different pieces). Remove a piece before adding another." : "You already have the maximum available quantity of this size in your bag.");
      return;
    }
    if (!writeStoredBag(result.items)) {
      setBagNotice("Your browser could not save this piece. Allow site storage or use Buy securely.");
      return;
    }
    setBagCount(result.items.reduce((sum, item) => sum + item.quantity, 0));
    setBagNotice(`Added ${result.added} to your bag${product.hasSizes ? ` in size ${variant.size}` : ""}.${result.reason === "quantity-limit" ? " The maximum available quantity is already in your bag." : ""}`);
  }

  // The disabled-looking buy button stays focusable; pressing it sends keyboard and screen reader users to the sizes.
  function focusSizeChoice() {
    if (product.hasSizes && !size) sizeGroupRef.current?.querySelector<HTMLButtonElement>("button:not(.sold-out)")?.focus();
  }

  async function subscribeRestock(event: React.FormEvent) {
    event.preventDefault();
    setRestockBusy(true);
    setRestockResult(null);
    const variantId = product.variants.find((variant) => variant.active && variant.size === effectiveSize)?.id ?? null;
    try {
      const response = await fetch("/api/restock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: restockEmail, productId: product.id, variantId }) });
      const result = await readJsonResponse<{ error?: string }>(response);
      setRestockResult({ size: effectiveSize, message: response.ok ? `We’ll email when ${product.name} (${effectiveSize}) returns.` : result.error || "We could not save that request." });
    } catch {
      setRestockResult({ size: effectiveSize, message: "We could not save that request. Check your connection and try again." });
    } finally {
      setRestockBusy(false);
    }
  }
  return (
    <main className="product-page">
      <ShopHeader bagCount={bagCount} back={{ href: safeShopReturnTo(returnTo), label: "← Shop" }} helpHref={whatsappHref(`Hi Sana, I have a question about the ${product.name}.`)} />
      <div className="product-page-grid">
        <section className="product-page-gallery">
          <div className="product-page-main"
            onTouchStart={({ touches }) => {
              touchStart.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
            }}
            onTouchCancel={() => { touchStart.current = null; }}
            onTouchEnd={({ changedTouches, touches }) => {
              const start = touchStart.current;
              touchStart.current = null;
              if (!start || touches.length || changedTouches.length !== 1) return;
              const step = gallerySwipeStep(changedTouches[0].clientX - start.x, changedTouches[0].clientY - start.y);
              if (step) setSelectedPhoto(images[(image + step + images.length) % images.length]);
            }}
          >
            <button type="button" className="product-zoom-trigger" onClick={() => setZoomOpen(true)} aria-label="Tap to zoom product photo"><img {...photo(images[image], "detail")} alt={`${product.name}, view ${image + 1}`} fetchPriority="high" decoding="async" /></button><span className="product-image-count" aria-live="polite">{image + 1} / {images.length}</span></div><div className="product-page-thumbs">{images.map((url, index) => <button key={url} className={image === index ? "active" : ""} onClick={() => setSelectedPhoto(url)} aria-label={`View product image ${index + 1}`} aria-pressed={image === index}><img {...photo(url, "thumb")} alt="" loading="lazy" decoding="async" /></button>)}</div></section>
        <section className="product-page-copy">
          <p className="kicker">{product.eyebrow}</p>
          <h1>{product.name}</h1>
          <div className="price-line"><strong>{money(product.price)}</strong>{product.compareAt > product.price && <del>{money(product.compareAt)}</del>}</div>
          <p className="tax-note">Inclusive of all taxes</p>
          <p className="shipping-note">Shipping is calculated from your delivery address and added at checkout before payment.</p>
          {product.deliveryEstimate.trim() && <p className="shipping-note">Estimated delivery: {product.deliveryEstimate}</p>}
          <div className="product-description">{describeSections(product.description).map((section, index) => <p key={index}>{section.label && <strong>{section.label}: </strong>}{section.text}</p>)}</div>
          {sizingUnclear && <aside className="sizing-clarification" id="sizing-clarification" role="note"><strong>Please confirm this fit with Sana</strong><p>This piece is described as free size. Check measurements and dispatch timing with Sana before choosing a size.</p><a href={whatsappHref(`Hi Sana, could you confirm the fit and pre-order timing for ${product.name}? The description and size choices seem different.`)} target="_blank" rel="noreferrer">Ask Sana on WhatsApp</a></aside>}
          <dl><div><dt>Colour</dt><dd>{product.color || "As shown"}</dd></div><div><dt>Fabric</dt><dd>{fabric || "Ask Sana before ordering"}</dd></div><div><dt>Includes</dt><dd>{product.includes}</dd></div></dl>
          {product.hasSizes ? <>
            <div className="product-choice-heading"><strong>Choose size</strong><button type="button" onClick={() => setShowGuide(!showGuide)} aria-expanded={showGuide} aria-controls="product-size-guide">Size guide</button></div>
            <div className="inline-size-guide" id="product-size-guide" hidden={!showGuide}>
              <table>
                <caption className="sr-only">General body measurements in inches</caption>
                <thead><tr><th scope="col">Size</th><th scope="col">Bust</th><th scope="col">Waist</th><th scope="col">Hip</th></tr></thead>
                <tbody>{[["S","36","32","40"],["M","38","34","42"],["L","40","36","44"],["XL","42","38","46"],["XXL","44","40","48"],["XXXL","46","42","50"],["4XL","48","44","52"]].map(([label, ...measurements]) => <tr key={label}><th scope="row">{label}</th>{measurements.map((value, index) => <td key={index}>{value}</td>)}</tr>)}</tbody>
              </table>
              <small>General body measurements in inches. Fit can vary by piece—ask Sana before ordering if you are between sizes.</small>
            </div>
            <div className="size-options" ref={sizeGroupRef} role="group" aria-label="Sizes">{product.variants.filter((variant) => variant.active).map((variant) => <button type="button" key={variant.id} className={`${size === variant.size ? "selected" : ""}${variant.stock <= 0 ? " sold-out" : ""}`.trim()} onClick={() => { setSize(variant.size); setQuantity((current) => Math.max(1, Math.min(current, variant.stock))); }} aria-pressed={size === variant.size} aria-label={variant.stock <= 0 ? `${variant.size}, sold out. Select to be notified when it returns` : undefined}>{variant.size}</button>)}</div>
            {!availableVariants.length && <p className="stock-note">No sizes currently available.</p>}
            {size && selectedStock <= 3 && selectedStock > 0 && <p className="stock-note">Only {selectedStock} left in {size}</p>}
          </> : <div className="no-size-choice"><strong>No size needed</strong><span>Free-size / unstitched piece</span></div>}
          {effectiveSize && selectedStock <= 0 && <form className="restock-form" onSubmit={subscribeRestock}><label><span>{product.hasSizes ? "Size sold out" : "Currently sold out"} — email me when it returns</span><input type="email" value={restockEmail} onChange={(event) => setRestockEmail(event.target.value)} placeholder="you@example.com" required disabled={restockBusy} /></label><button type="submit" disabled={restockBusy}>{restockBusy ? "Saving…" : "Notify me"}</button>{restockNotice && <small role="status">{restockNotice}</small>}</form>}
          {canBuy && <div className="product-quantity"><span id="product-quantity-label">Quantity</span><div className="quantity-control" role="group" aria-labelledby="product-quantity-label"><button type="button" onClick={() => setQuantity((current) => Math.max(1, current - 1))} disabled={quantity <= 1} aria-label="Decrease quantity">−</button><span aria-live="polite">{quantity}</span><button type="button" onClick={() => setQuantity((current) => Math.min(maxQuantity, current + 1))} disabled={quantity >= maxQuantity} aria-label="Increase quantity">+</button></div></div>}
          <div ref={mainActionRef}>{canBuy ? <div className="product-actions"><Link className="button button-dark product-buy" href={`/checkout?product=${encodeURIComponent(product.id)}&size=${encodeURIComponent(effectiveSize)}&qty=${quantity}`}>Buy securely · {money(product.price * quantity)}</Link><button type="button" className="button product-add-bag" onClick={addToBag}>Add to bag</button>{bagNotice && <p className="product-bag-notice" role="status">{bagNotice} <Link href="/shop?bag=open">View bag</Link></p>}</div> : <button type="button" className="button button-dark product-buy product-buy-unavailable" aria-disabled="true" aria-describedby={sizingUnclear ? "sizing-clarification" : product.hasSizes && !size ? "size-selection-help" : undefined} onClick={focusSizeChoice}>{product.hasSizes ? (size ? "This size is sold out" : "Choose a size to buy securely") : "This piece is sold out"}</button>}</div>
          {product.hasSizes && !size && <p className="stock-note" id="size-selection-help">Choose your preferred size before checkout.</p>}
          <button type="button" className={`wishlist-button ${saved ? "is-active" : ""}`} onClick={toggleWishlist} disabled={wishlistBusy}>{wishlistBusy ? "Saving…" : saved ? "Saved to wishlist" : "Save to wishlist"}</button>
          {wishlistNotice && <p className="field-notice" role="alert">{wishlistNotice}</p>}
          <div className="product-assurances"><span>Secure server-verified payment</span><span>Size exchange support</span><span>Online order tracking</span></div>
        </section>
      </div>
      <section className="product-page-story"><p className="kicker">Look closer</p><h2>Real photos. Every useful angle.</h2><p>Phone-shot details stay uncropped on a softly balanced canvas, so the colour, length and finishing remain easy to judge.</p></section>
      {stickyAction && !zoomOpen && <div className="product-sticky-action">{bagNotice && <p>{bagNotice} <Link href="/shop?bag=open">View bag</Link></p>}<span><strong>{money(product.price * quantity)}</strong><small>{product.hasSizes ? (size ? `Size ${size}` : "Choose size") : "Free size"}</small></span>{sizingUnclear ? <a href={whatsappHref(`Hi Sana, could you confirm the fit and pre-order timing for ${product.name}?`)} target="_blank" rel="noreferrer">Ask Sana</a> : <button type="button" onClick={() => { if (product.hasSizes && (!size || !selectedStock)) { sizeGroupRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); sizeGroupRef.current?.querySelector<HTMLButtonElement>("button:not(.sold-out)")?.focus({ preventScroll: true }); return; } addToBag(); }} disabled={!availableVariants.length}>{!availableVariants.length ? "Sold out" : product.hasSizes && (!size || !selectedStock) ? "Choose size" : "Add to bag"}</button>}</div>}
      {zoomOpen && <div ref={zoomRef} className="product-zoom" role="dialog" aria-modal="true" aria-label={`Zoomed photo of ${product.name}`} onClick={(event) => { if (event.target === event.currentTarget) closeZoom(); }}><button type="button" aria-label="Close zoom" onClick={closeZoom}>×</button><img src={images[image]} alt={`${product.name}, enlarged view ${image + 1}`} /><span>{image + 1} / {images.length}</span></div>}
      <WhatsAppFloat message={whatsappMessage} />
    </main>
  );
}
