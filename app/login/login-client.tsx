"use client";

import { useRef, useState } from "react";
import BrandLogo from "../components/brand-logo";
import { codeProblem, emailProblem, passwordProblem } from "../../lib/form-rules";

type Mode = "signin" | "signup" | "recovery" | "code";
type Field = "name" | "email" | "password" | "code";

function nameProblem(value: string) {
  return value.trim() ? "" : "Enter your name.";
}

function FieldError({ field, message }: { field: Field; message?: string }) {
  return message ? <small id={`login-${field}-error`} className="form-field-error">{message}</small> : null;
}

export default function LoginClient({ returnTo, initialMode = "signin" }: { returnTo: string; initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const emailRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [isError, setIsError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const codeMode = mode === "code" || mode === "recovery" || mode === "signup";
  const recovery = mode === "recovery";

  function switchMode(next: Mode) {
    setMode(next); setNotice(""); setIsError(false); setSent(false); setCode(""); setFieldErrors({});
  }

  // Problems are shown next to each field (in form order) and focus moves to the first one, instead of browser pop-ups.
  function checkFields(checks: Partial<Record<Field, string>>) {
    const errors = Object.fromEntries(Object.entries(checks).filter(([, message]) => message)) as Partial<Record<Field, string>>;
    setFieldErrors(errors);
    const first = Object.keys(errors)[0] as Field | undefined;
    if (first) document.getElementById(`login-${first}`)?.focus();
    return !first;
  }

  function fieldProps(field: Field) {
    return {
      id: `login-${field}`,
      "aria-invalid": fieldErrors[field] ? true : undefined,
      "aria-describedby": fieldErrors[field] ? `login-${field}-error` : undefined,
    };
  }

  async function read(response: Response) {
    try { return await response.json() as { error?: string }; } catch { return {}; }
  }

  async function sendCode() {
    if (!checkFields({ name: mode === "signup" ? nameProblem(name) : "", email: emailProblem(email) })) return;
    setBusy(true); setNotice(""); setIsError(false);
    try {
      const response = await fetch("/api/auth/request-code", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, purpose: recovery ? "recovery" : "sign_in" }) });
      const result = await read(response);
      if (!response.ok) { setNotice(result.error || "We could not send a code"); setIsError(true); }
      else { setSent(true); setNotice(`A 6-digit code was sent to ${email.trim().toLowerCase()}.`); }
    } catch {
      setNotice("We could not send a code. Check your connection and try again."); setIsError(true);
    }
    setBusy(false);
  }

  async function signInWithPassword(event: React.FormEvent) {
    event.preventDefault();
    if (!checkFields({ email: emailProblem(email), password: password ? "" : "Enter your password." })) return;
    setBusy(true); setNotice(""); setIsError(false);
    const endpoint = "/api/auth/password/login";
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
      const result = await read(response);
      if (!response.ok) { setNotice(result.error || "We could not continue"); setIsError(true); setBusy(false); return; }
      window.location.assign(returnTo);
    } catch {
      setNotice("We could not continue. Please try again."); setIsError(true); setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    if (!checkFields({
      name: mode === "signup" ? nameProblem(name) : "",
      email: emailProblem(email),
      code: codeProblem(code),
      password: recovery || mode === "signup" ? passwordProblem(password) : "",
    })) return;
    setBusy(true); setNotice(""); setIsError(false);
    const endpoint = recovery ? "/api/auth/password/reset" : mode === "signup" ? "/api/auth/password/register" : "/api/auth/verify-code";
    const body = recovery ? { email, code, password } : mode === "signup" ? { name, email, code, password } : { email, code, purpose: "sign_in" };
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const result = await read(response);
      if (!response.ok) { setNotice(result.error || "We could not verify that code"); setIsError(true); setBusy(false); return; }
      window.location.assign(returnTo);
    } catch {
      setNotice("We could not continue. Please try again."); setIsError(true); setBusy(false);
    }
  }

  const heading = mode === "signup" ? "Create your account" : recovery ? "Set a new password" : codeMode ? "Sign in with email" : "Welcome back";
  const intro = mode === "signup"
    ? "Save your wishlist, delivery addresses and order history in one place."
    : recovery
      ? "We’ll verify your email with a one-time code, then securely save your new password."
      : codeMode
        ? "A one-time email code is available if you prefer not to use a password."
        : "Sign in to see your favourites, saved addresses and every order in one place.";

  return <main className="auth-page"><BrandLogo variant="stacked" className="auth-brand" priority /><section className="auth-card"><p className="kicker">{mode === "signup" ? "Your Sana account" : recovery ? "Account recovery" : "Your Sana account"}</p><h1>{heading}</h1><p>{intro}</p>{codeMode ? <form onSubmit={verifyCode} noValidate>{mode === "signup" && <label><span>Your name</span><input {...fieldProps("name")} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required disabled={busy} /><FieldError field="name" message={fieldErrors.name} /></label>}<label><span>Email address</span><input ref={emailRef} {...fieldProps("email")} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required disabled={busy || sent} /><FieldError field="email" message={fieldErrors.email} /></label>{sent && <><label><span>6-digit code</span><input {...fieldProps("code")} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} autoComplete="one-time-code" required disabled={busy} autoFocus /><FieldError field="code" message={fieldErrors.code} /></label>{(recovery || mode === "signup") && <label><span>{recovery ? "New password" : "Create a password"}</span><input {...fieldProps("password")} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={10} required disabled={busy} /><small>At least 10 characters, including a letter and a number.</small><FieldError field="password" message={fieldErrors.password} /></label>}</>}{notice && <p className={`auth-notice ${isError ? "error" : ""}`} role={isError ? "alert" : "status"}>{notice}</p>}{sent ? <button className="button button-dark" disabled={busy}>{busy ? "Verifying…" : recovery ? "Save new password" : mode === "signup" ? "Verify and create account" : "Verify and continue"}</button> : <button type="button" className="button button-dark" onClick={sendCode} disabled={busy}>{busy ? "Sending…" : mode === "signup" ? "Verify my email" : "Email me a code"}</button>}</form> : <form onSubmit={signInWithPassword} noValidate><label><span>Email address</span><input {...fieldProps("email")} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required disabled={busy} /><FieldError field="email" message={fieldErrors.email} /></label><label><span>Password</span><input {...fieldProps("password")} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required disabled={busy} /><FieldError field="password" message={fieldErrors.password} /></label>{notice && <p className={`auth-notice ${isError ? "error" : ""}`} role={isError ? "alert" : "status"}>{notice}</p>}<button className="button button-dark" disabled={busy}>{busy ? "Please wait…" : "Sign in"}</button></form>}<div className="auth-links">{sent && <><button type="button" onClick={sendCode} disabled={busy}>Send another code</button><button type="button" onClick={() => { setSent(false); setCode(""); setNotice(""); setIsError(false); setFieldErrors({}); requestAnimationFrame(() => emailRef.current?.focus()); }} disabled={busy}>Use a different email</button></>}{mode === "signin" && <><button type="button" onClick={() => switchMode("recovery")}>Forgot password?</button><button type="button" onClick={() => switchMode("code")}>Use an email code</button><button type="button" onClick={() => switchMode("signup")}>Create an account</button></>}{mode === "signup" && <button type="button" onClick={() => switchMode("signin")}>Already have an account? Sign in</button>}{mode === "code" && <><button type="button" onClick={() => switchMode("signin")}>Use password instead</button><button type="button" onClick={() => switchMode("signup")}>Create an account</button></>}{recovery && <button type="button" onClick={() => switchMode("signin")}>Back to sign in</button>}</div></section></main>;
}
