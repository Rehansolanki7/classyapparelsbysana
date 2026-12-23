import { isInternalPath } from "../../lib/security";
import LoginClient from "./login-client";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ return_to?: string; mode?: string }> }) {
  const params = await searchParams;
  // A repeated ?return_to=a&return_to=b arrives as an array, so check the type before using it.
  const returnTo = typeof params.return_to === "string" && isInternalPath(params.return_to) ? params.return_to : "/account";
  const mode = params.mode === "recovery" || params.mode === "code" || params.mode === "signup" ? params.mode : "signin";
  return <LoginClient returnTo={returnTo} initialMode={mode} />;
}
