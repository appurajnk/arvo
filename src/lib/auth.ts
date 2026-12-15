import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { prisma } from "./db";
import { getSettings } from "./settings";

if (process.env.APP_URL && !process.env.AUTH_URL) process.env.AUTH_URL = process.env.APP_URL;

/**
 * Google is the only way in, and only for people who were invited:
 * the email must belong to an active user row. Google credentials live in the database,
 * so the config is resolved per request.
 */
export const { handlers, auth, signIn, signOut } = NextAuth(async () => {
  const google = await getSettings("google");
  return {
    secret: process.env.AUTH_SECRET,
    trustHost: true,
    session: { strategy: "jwt" as const, maxAge: 60 * 60 * 24 * 14 },
    pages: { signIn: "/login", error: "/login" },
    providers:
      google.clientId && google.clientSecret
        ? [Google({ clientId: google.clientId, clientSecret: google.clientSecret })]
        : [],
    callbacks: {
      async signIn({ profile }) {
        const email = profile?.email?.toLowerCase();
        if (!email || profile?.email_verified === false) return false;
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.active) return false;
        await prisma.user.update({
          where: { id: user.id },
          data: {
            lastLoginAt: new Date(),
            image: typeof profile?.picture === "string" ? profile.picture : user.image,
            name: user.name || profile?.name || email,
          },
        });
        return true;
      },
      async jwt({ token, profile }) {
        if (profile?.email) {
          const user = await prisma.user.findUnique({ where: { email: profile.email.toLowerCase() } });
          if (user) token.uid = user.id;
        }
        return token;
      },
      async session({ session, token }) {
        if (session.user && typeof token.uid === "string") session.user.id = token.uid;
        return session;
      },
    },
  };
});
