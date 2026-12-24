import Link from "next/link";
import BrandLogo from "./components/brand-logo";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return <main className="checkout-shell checkout-success checkout-empty">
    <BrandLogo variant="stacked" className="checkout-success-brand" priority />
    <p className="kicker">Page not found</p>
    <h1>We couldn’t find that page.</h1>
    <p>The link may be old, or the piece may no longer be available.</p>
    <div className="checkout-success-actions"><Link className="button button-dark" href="/shop">Browse the shop</Link><Link className="text-link" href="/">Back to home</Link></div>
  </main>;
}
