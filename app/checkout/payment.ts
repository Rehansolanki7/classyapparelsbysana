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
