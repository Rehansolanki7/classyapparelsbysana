// Price filter options built from the prices in the catalogue, so the dropdown always matches the real range.
export type PriceBand = { id: string; label: string; above: number | null; upTo: number | null };

const ROUND_TO = 500;

function formatRupees(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
}

export function priceBands(prices: number[]): PriceBand[] {
  const sorted = prices.filter((price) => Number.isFinite(price) && price > 0).sort((a, b) => a - b);
  if (sorted.length < 2) return [];
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  // Cut points at the quartiles, rounded to friendly amounts, kept strictly inside the real range.
  const cuts = [0.25, 0.5, 0.75]
    .map((share) => Math.round(sorted[Math.floor(share * (sorted.length - 1))] / ROUND_TO) * ROUND_TO)
    .filter((cut, index, all) => cut > low && cut < high && all.indexOf(cut) === index);
  if (!cuts.length) return [];
  const edges = [null, ...cuts, null] as const;
  return edges.slice(0, -1).map((above, index) => {
    const upTo = edges[index + 1];
    const label = above === null ? `Up to ${formatRupees(upTo as number)}` : upTo === null ? `Above ${formatRupees(above)}` : `${formatRupees(above)} – ${formatRupees(upTo)}`;
    return { id: String(index), label, above, upTo };
  });
}

export function inPriceBand(price: number, band: PriceBand) {
  return (band.above === null || price > band.above) && (band.upTo === null || price <= band.upTo);
}
