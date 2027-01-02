export function formatPaise(paise: number) {
  const rupees = Math.round(Number(paise) || 0) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatRupees(rupees: number) {
  return formatPaise(Math.round((Number(rupees) || 0) * 100));
}
