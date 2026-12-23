"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function SignInContent() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/";

  return (
    <main className="signin-page">
      <div className="signin-card">
        <p className="signin-eyebrow">DevSecOps Portfolio</p>
        <h1 className="signin-title">Sign in</h1>
        <p className="signin-copy">
          Authentication is required to access this page.
        </p>
        <button
          type="button"
          className="btn signin-btn"
          onClick={() => signIn("keycloak", { callbackUrl })}
        >
          Continue with Keycloak
        </button>
        <p className="signin-hint">
          Test account: <code>testuser</code> / <code>T3stUser@2026!</code>
        </p>
      </div>
    </main>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<main className="signin-page"><p>Loading…</p></main>}>
      <SignInContent />
    </Suspense>
  );
}
