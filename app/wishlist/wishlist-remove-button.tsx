"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function WishlistRemoveButton({ productId, name }: { productId: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/wishlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId, remove: true }) });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch {
      setError("We could not remove that. Please try again.");
      setBusy(false);
    }
  }

  return <>
    <button type="button" className="text-link" onClick={remove} disabled={busy} aria-label={`Remove ${name} from wishlist`}>{busy ? "Removing…" : "Remove"}</button>
    {error && <small role="alert">{error}</small>}
  </>;
}
