import type { Metadata } from "next";
import TrackOrderClient from "./track-order-client";
import { currentUser } from "../../lib/auth";

export const metadata: Metadata = {
  title: "Track your order",
  description: "Check the latest status of your Classy Apparels order.",
  robots: { index: false, follow: false },
};

export default async function TrackOrderPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const params = await searchParams;
  // Signed-in customers arriving from "My orders" should not have to retype their own email.
  let initialEmail = "";
  if (params.order) {
    try {
      const user = await currentUser();
      if (user && !user.adminAuthenticated) initialEmail = user.email;
    } catch { /* The guest form still works without a session. */ }
  }
  return <TrackOrderClient initialOrderNumber={(params.order ?? "").slice(0, 32)} initialEmail={initialEmail} />;
}
