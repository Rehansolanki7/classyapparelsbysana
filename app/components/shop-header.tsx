import Link from "next/link";
import BrandLogo from "./brand-logo";

// One header for the shop and product pages. Pages differ only in their back link and what the bag and search buttons do.
export function BagIcon() {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg>;
}

function SearchIcon() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
}

export default function ShopHeader({ bagCount, bagOpen, onOpenBag, onSearch, showSearch = true, helpHref, back = { href: "/", label: "← Home" } }: {
  bagCount: number;
  bagOpen?: boolean;
  onOpenBag?: () => void;
  onSearch?: () => void;
  showSearch?: boolean;
  helpHref: string;
  back?: { href: string; label: string };
}) {
  const bagLabel = `Open bag with ${bagCount} items`;
  const count = bagCount > 0 ? <span>{bagCount}</span> : null;
  const searchContent = <><SearchIcon /><span className="shop-header-search-text">Search</span></>;
  return (
    <header className="shop-header">
      <Link href={back.href} className="checkout-back">{back.label}</Link>
      <BrandLogo className="checkout-wordmark" priority />
      <div className="shop-header-actions">
        {showSearch && (onSearch
          ? <button type="button" className="shop-header-search" onClick={onSearch} aria-label="Search products">{searchContent}</button>
          : <Link href="/shop?focus=search" className="shop-header-search" aria-label="Search products">{searchContent}</Link>)}
        <Link href="/wishlist">Wishlist</Link>
        <Link href="/account">My orders</Link>
        <Link href="/track-order">Track order</Link>
        <a href={helpHref} target="_blank" rel="noreferrer">Need help?</a>
        <Link className="shop-mobile-account" href="/account" aria-label="My account">Account</Link>
        <Link className="shop-mobile-track" href="/track-order">Track</Link>
        {onOpenBag
          ? <button type="button" className="shop-bag-button" onClick={onOpenBag} aria-label={bagLabel} aria-expanded={bagOpen} aria-controls="shop-bag"><BagIcon />{count}</button>
          : <Link className="shop-bag-button" href="/shop?bag=open" aria-label={bagLabel}><BagIcon />{count}</Link>}
      </div>
    </header>
  );
}
