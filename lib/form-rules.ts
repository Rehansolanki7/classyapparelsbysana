// Pure form rules shared by the server routes and the browser forms, so the same message appears in both places.
export function emailProblem(value: string) {
  const email = value.trim();
  if (!email) return "Enter your email address.";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Enter an email address like name@example.com.";
}

export function passwordProblem(password: string) {
  if (password.length < 10) return "Use at least 10 characters for your password.";
  if (password.length > 200) return "Password is too long.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Include at least one letter and one number.";
  return "";
}

export function codeProblem(value: string) {
  return /^\d{6}$/.test(value.trim()) ? "" : "Enter the 6-digit code from your email.";
}
