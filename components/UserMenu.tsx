"use client";

import { signIn, signOut, useSession } from "next-auth/react";

export default function UserMenu() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <span className="auth-status">…</span>;
  }

  if (!session) {
    return (
      <button
        type="button"
        className="auth-btn auth-btn--signin"
        onClick={() => signIn("keycloak")}
        aria-label="Sign in"
      >
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <polyline points="10 17 15 12 10 7" />
          <line x1="15" y1="12" x2="3" y2="12" />
        </svg>
        Sign in
      </button>
    );
  }

  return (
    <span className="auth-user">
      <span className="auth-user-name">
        {session.user?.name ?? session.user?.email}
        {session.roles?.includes("app-admin") && (
          <span className="auth-badge">admin</span>
        )}
      </span>
      <button
        type="button"
        className="auth-btn auth-btn--signout"
        onClick={() => signOut({ callbackUrl: "/" })}
      >
        Sign out
      </button>
    </span>
  );
}
