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
