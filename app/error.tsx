"use client";

import Link from "next/link";
import BrandLogo from "./components/brand-logo";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <main className="checkout-shell checkout-success checkout-empty">
    <BrandLogo variant="stacked" className="checkout-success-brand" priority />
    <p className="kicker">Something went wrong</p>
    <h1>This page didn’t load.</h1>
    <p>It’s usually temporary. Please try again, or head back to the shop.</p>
    <div className="checkout-success-actions"><button type="button" className="button button-dark" onClick={() => retry()}>Try again</button><Link className="text-link" href="/shop">Browse the shop</Link></div>
  </main>;
}
