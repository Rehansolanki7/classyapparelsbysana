// Plain-language wording for the admin Activity log. Every event that
// recordEvent() writes should have an entry here; tests/admin-activity-day.test.ts
// checks that against the source code.
const activityWording: Record<string, { label: string; summary: string }> = {
  "auth.account_created": { label: "New customer account", summary: "A customer created an account on the store." },
  "auth.registration_rate_limited": { label: "Sign-up blocked by rate limit", summary: "Too many sign-up attempts came from one connection, so they were paused." },
  "auth.password_login_succeeded": { label: "Customer signed in", summary: "A customer signed in with their email and password." },
  "auth.password_login_failed": { label: "Customer sign-in failed", summary: "A sign-in used a wrong email or password." },
  "auth.password_login_rate_limited": { label: "Sign-in blocked by rate limit", summary: "Too many sign-in attempts came from one connection, so they were paused." },
  "auth.password_reset_succeeded": { label: "Customer reset their password", summary: "A customer set a new password from a recovery link." },
  "auth.password_reset_failed": { label: "Password reset failed", summary: "A password reset used an invalid or expired recovery link." },
  "auth.password_reset_rate_limited": { label: "Password reset blocked by rate limit", summary: "Too many reset attempts came from one connection, so they were paused." },
  "auth.email_code_request_failed": { label: "Email sign-in code not sent", summary: "A one-time sign-in code could not be sent. Check the email connection if this repeats." },
  "auth.email_code_rate_limited": { label: "Email code request blocked by rate limit", summary: "Too many code requests came from one connection, so they were paused." },
  "auth.email_code_login_succeeded": { label: "Customer signed in with an email code", summary: "A customer signed in with a one-time code sent to their email." },
  "auth.email_code_verify_failed": { label: "Email sign-in code rejected", summary: "A one-time code was wrong or had expired." },
  "auth.email_code_verify_rate_limited": { label: "Code check blocked by rate limit", summary: "Too many code checks came from one connection, so they were paused." },
  "admin.mfa_sign_in_succeeded": { label: "Admin signed in", summary: "An administrator signed in with both the access key and the PIN." },
  "admin.mfa_pin_requested": { label: "Admin PIN sent", summary: "A one-time admin PIN was emailed to the owner mailbox." },
  "admin.mfa_pin_request_failed": { label: "Admin PIN could not be sent", summary: "The admin PIN email failed. Check the email connection before trying again." },
  "admin.mfa_pin_request_rate_limited": { label: "Admin PIN request blocked by rate limit", summary: "Too many PIN requests were made, so further requests were paused." },
  "admin.mfa_pin_verify_failed": { label: "Admin PIN rejected", summary: "The admin PIN was wrong or had expired." },
  "admin.mfa_pin_verify_rate_limited": { label: "Admin PIN check blocked by rate limit", summary: "Too many PIN checks were made, so further checks were paused." },
  "admin.storefront_content_updated": { label: "Homepage content published", summary: "Homepage text, photos or the slideshow were saved and are live." },
  "admin.shipping_rates_published": { label: "Shipping prices published", summary: "Delivery prices and delivery-day estimates were saved and are live." },
  "admin.shipping_rates_publish_failed": { label: "Shipping price update failed", summary: "The delivery prices were not saved, so customers still see the previous prices." },
  "admin.order_legal_hold_enabled": { label: "Order legal hold enabled", summary: "The order is on legal hold, so automatic data cleanup will skip it." },
  "admin.order_legal_hold_removed": { label: "Order legal hold removed", summary: "The order's legal hold was removed, so normal data cleanup applies again." },
  "instagram.sync_failed": { label: "Instagram check failed", summary: "New Instagram posts could not be fetched, so no drafts were created. The Instagram connection may need to be renewed." },
  "instagram.token_renewal_failed": { label: "Instagram connection nearly expired", summary: "The Instagram connection could not renew itself and expires soon. Generate a new token and update it in the hosting settings." },
  "checkout.reservation_released_by_customer": { label: "Bag reservation released", summary: "A customer left checkout, so the stock held for them was released." },
  "checkout.reservation_cleanup_failed": { label: "Stock hold could not be released", summary: "A temporary stock hold could not be released automatically after a checkout problem." },
  "checkout.reservation_failed": { label: "Bag reservation failed", summary: "The selected stock could not be reserved, so payment was not opened." },
  "checkout.order_creation_failed": { label: "Checkout order creation failed", summary: "The local order record could not be created, so payment should not have opened." },
  "checkout.payment_order_unavailable": { label: "Payment order could not be created", summary: "Razorpay did not return a valid payment order. No payment was taken." },
  "checkout.payment_order_save_failed": { label: "Payment order could not be saved", summary: "Razorpay created a payment order, but its reference was not saved here." },
  "checkout.payment_captured": { label: "Payment captured", summary: "Razorpay confirmed the customer's payment." },
  "checkout.payment_signature_failed": { label: "Payment signature rejected", summary: "A payment confirmation failed the security check and was not accepted." },
  "checkout.payment_captured_refund_required": { label: "Captured payment needs a refund", summary: "A payment was taken for an order that could not be accepted, so it must be refunded." },
  "checkout.captured_payment_not_fulfillable": { label: "Captured payment blocked from fulfilment", summary: "A confirmed payment could not be sent to packing. Review the order before dispatching." },
  "checkout.automatic_refund_requested": { label: "Automatic refund requested", summary: "The system asked Razorpay to refund a payment." },
  "checkout.automatic_refund_failed": { label: "Automatic refund failed", summary: "The system could not request the refund. Check the order in Razorpay." },
  "payment.refund_amount_mismatch": { label: "Refund amount did not match order", summary: "Razorpay reported a refund amount that differs from the order total. Check Razorpay." },
  "payment.refund_id_mismatch": { label: "Refund reference did not match order", summary: "Razorpay reported a refund that does not match this order. Check Razorpay." },
  "account.password_updated": { label: "Customer changed their password", summary: "A customer updated their account password." },
  "account.profile_updated": { label: "Customer updated their profile", summary: "A customer changed their name or profile details." },
  "account.address_created": { label: "Delivery address saved", summary: "A customer added a delivery address." },
  "account.address_updated": { label: "Delivery address updated", summary: "A customer changed a saved delivery address." },
  "account.address_deleted": { label: "Delivery address removed", summary: "A customer deleted a saved delivery address." },
  "account.address_create_failed": { label: "Delivery address not saved", summary: "A customer's new address could not be saved." },
  "account.address_update_failed": { label: "Delivery address update failed", summary: "A customer's address change could not be saved." },
  "privacy.data_export_created": { label: "Customer data export created", summary: "A customer asked for a copy of their data." },
  "privacy.data_export_failed": { label: "Customer data export failed", summary: "A copy of a customer's data could not be created." },
  "privacy.deletion_code_sent": { label: "Account deletion code sent", summary: "A customer asked to delete their account and was emailed a confirmation code." },
  "privacy.deletion_code_failed": { label: "Account deletion code not sent", summary: "A customer asked to delete their account, but the confirmation code could not be sent." },
  "privacy.deletion_completed": { label: "Customer account deleted", summary: "A customer account and its personal data were deleted at their request." },
  "privacy.deletion_email_failed": { label: "Deletion confirmation email failed", summary: "The account was deleted, but the confirmation email could not be sent." },
  "privacy.deletion_failed": { label: "Account deletion failed", summary: "A customer's account deletion could not be completed." },
  "retention.daily_cleanup_completed": { label: "Daily data cleanup finished", summary: "Expired codes, old checkout records and inactive accounts were cleaned up." },
};

/** Sentence-cased event name with repeated words removed, e.g. "auth.auth_login_failed" -> "Auth login failed". */
export function humanizeEventType(eventType: string) {
  const sentence = [...new Set(eventType.toLowerCase().split(/[._\s]+/).filter(Boolean))].join(" ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export function hasPlainLabel(eventType: string) {
  return Object.hasOwn(activityWording, eventType);
}

export function activityLabel(eventType: string) {
  return hasPlainLabel(eventType) ? activityWording[eventType].label : humanizeEventType(eventType);
}

export function activitySummary(eventType: string) {
  return hasPlainLabel(eventType) ? activityWording[eventType].summary : "Recorded by the system. The detail below has the specifics.";
}

// MySQL DATETIME values are written and read in UTC (db/index.ts uses timezone "Z").
function storedDate(value: string) {
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value.replace(" ", "T")}Z`);
}

const indiaDayParts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const indiaTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/** The event's calendar day in India time, as YYYY-MM-DD (the value a date input uses). */
export function activityDayInIndia(createdAt: string) {
  const date = storedDate(createdAt);
  if (Number.isNaN(date.valueOf())) return "";
  const parts = Object.fromEntries(indiaDayParts.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** An empty day means "All days". */
export function matchesActivityDay(createdAt: string, day: string) {
  return !day || activityDayInIndia(createdAt) === day;
}

export function formatActivityTime(createdAt: string) {
  const date = storedDate(createdAt);
  return Number.isNaN(date.valueOf()) ? createdAt : `${indiaTime.format(date)} IST`;
}
