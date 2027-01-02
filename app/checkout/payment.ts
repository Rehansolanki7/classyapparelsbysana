type WeightedProduct = { id: string; packedWeightGrams: number };

export function checkoutWeightGrams(
  items: { productId: string; quantity: number }[],
  products: WeightedProduct[],
  rejectedCatalog: WeightedProduct[] | null,
): number | null {
  if (items.length === 0) return 0;
  // The order API does not identify the offending item. Only a fresh server
  // catalogue from the dynamic checkout route can clear this rejection.
  if (products === rejectedCatalog) return null;
  let total = 0;
  for (const item of items) {
    const weight = products.find(product => product.id === item.productId)?.packedWeightGrams;
    if (weight === undefined || !Number.isFinite(weight) || weight <= 0) return null;
    total += weight * item.quantity;
  }
  return total;
}

export function shippingRupees(paise: unknown) {
  return typeof paise === "number" && Number.isSafeInteger(paise) && paise >= 0 ? paise / 100 : null;
}

let loading: Promise<boolean> | undefined;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  if (loading) return loading;
  loading = new Promise<boolean>((resolve) => {
    const src = "https://checkout.razorpay.com/v1/checkout.js";
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    const script = existing ?? document.createElement("script");
    const timeout = window.setTimeout(finish, 15_000);
    function finish() {
      window.clearTimeout(timeout);
      script.removeEventListener("load", finish);
      script.removeEventListener("error", finish);
      if (!window.Razorpay) script.remove();
      resolve(Boolean(window.Razorpay));
    }
    script.addEventListener("load", finish);
    script.addEventListener("error", finish);
    if (!existing) {
      script.src = src;
      script.async = true;
      document.head.appendChild(script);
    }
  }).finally(() => { loading = undefined; });
  return loading;
}
