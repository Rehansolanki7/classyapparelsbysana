type Tracking = { courierName: string; trackingNumber: string; trackingUrl: string };
export type TrackingEdits = Partial<Tracking>;

// Track only fields the operator changed. Reverting an edit releases that field to polling.
export function editTracking(saved: Tracking, edits: TrackingEdits, change: TrackingEdits) {
  const next = { ...edits, ...change };
  for (const key of ["courierName", "trackingNumber", "trackingUrl"] as const) {
    if (next[key] === saved[key]) delete next[key];
  }
  return next;
}

// A tracking URL is useful only when the complete value can be stored.
const trackingFields = [
  ["courierName", "Courier name", 100],
  ["trackingNumber", "Tracking number", 120],
  ["trackingUrl", "Tracking link", 500],
] as const;

export function validateTrackingEdits(payload: TrackingEdits) {
  const tracking: TrackingEdits = {};
  for (const [key, label, max] of trackingFields) {
    const value = payload[key];
    if (value === undefined) continue;
    if (typeof value !== "string") return { error: "Invalid tracking details." } as const;
    const cleaned = value.trim().replace(/[<>]/g, "");
    if (Array.from(cleaned).length > max) return { error: `${label} must be ${max} characters or fewer.` } as const;
    tracking[key] = cleaned;
  }
  if (tracking.trackingUrl && !/^https:\/\//i.test(tracking.trackingUrl)) {
    return { error: "Tracking link must start with https://" } as const;
  }
  return { tracking };
}
