import type { NextAuthOptions } from "next-auth";
import KeycloakProvider from "next-auth/providers/keycloak";

const KEYCLOAK_ISSUER =
  process.env.KEYCLOAK_ISSUER ||
  "https://keycloak.portfolio.local/auth/realms/portfolio";
// In-cluster, Keycloak is reached over the internal ClusterIP service to
// avoid hairpinning through the public LoadBalancer VIP. The `iss` claim in
// issued tokens still uses the browser-facing KEYCLOAK_ISSUER.
const KEYCLOAK_INTERNAL = process.env.KEYCLOAK_INTERNAL_ISSUER;

export const authOptions: NextAuthOptions = {
  providers: [
    KeycloakProvider({
      clientId: process.env.KEYCLOAK_CLIENT_ID || "portfolio-app",
      clientSecret: process.env.KEYCLOAK_CLIENT_SECRET || "",
      issuer: KEYCLOAK_ISSUER,
      // Disable OIDC discovery: its advertised endpoints are public URLs that
      // are not reachable from inside the cluster (default-deny-all netpol).
      wellKnown: "",
      authorization: {
        url: `${KEYCLOAK_ISSUER}/protocol/openid-connect/auth`,
        params: { scope: "openid email profile" },
      },
      token: {
        url: `${KEYCLOAK_INTERNAL || KEYCLOAK_ISSUER}/protocol/openid-connect/token`,
      },
      userinfo: {
        url: `${KEYCLOAK_INTERNAL || KEYCLOAK_ISSUER}/protocol/openid-connect/userinfo`,
      },
      jwks_endpoint: `${KEYCLOAK_INTERNAL || KEYCLOAK_ISSUER}/protocol/openid-connect/certs`,
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 30 * 60, // 30 minutes
  },
  callbacks: {
    async jwt({ token, account }) {
      // Persist the Keycloak access token and realm roles in the JWT
      if (account) {
        token.accessToken = account.access_token;
        token.idToken = account.id_token;
        // Decode realm_access roles from the access token payload
        if (account.access_token) {
          try {
            const payload = JSON.parse(
              Buffer.from(account.access_token.split(".")[1], "base64").toString(
                "utf-8",
              ),
            );
            token.roles = payload?.realm_access?.roles ?? [];
          } catch {
            token.roles = [];
          }
        }
      }
      return token;
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken as string | undefined;
      session.roles = (token.roles as string[]) ?? [];
      return session;
    },
  },
  pages: {
    signIn: "/auth/signin",
  },
};

// Extend next-auth types
declare module "next-auth" {
  interface Session {
    accessToken?: string;
    roles: string[];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    idToken?: string;
    roles?: string[];
  }
}
