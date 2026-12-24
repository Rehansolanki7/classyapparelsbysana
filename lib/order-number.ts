// Order numbers are "CAS" followed by digits. Customers often paste them with spaces or hyphens, so clean those first.
export const ORDER_NUMBER_PATTERN = /^CAS\d{10,16}$/;

export function cleanOrderNumber(value: string) {
  return value.toUpperCase().replace(/[\s-]+/g, "").slice(0, 32);
}

export function orderNumberProblem(value: string) {
  const cleaned = cleanOrderNumber(value);
  if (!cleaned) return "Enter your order number. It starts with CAS and is in your confirmation email.";
  return ORDER_NUMBER_PATTERN.test(cleaned) ? "" : "Order numbers start with CAS followed by digits, for example CAS12345678901234.";
}
