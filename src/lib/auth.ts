import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { prisma } from './prisma';
import { logActivity } from './activity';
import { checkRateLimit, recordFailure, resetRateLimit } from './rateLimit';

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

/**
 * Compared against when no user matches, so a wrong email and a wrong password
 * take the same amount of time. Without this, response timing leaks which
 * email addresses exist.
 */
const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8W7dGZ0Nl0V0mQ4nq1sV1yQ7Z1YQzO';

// Per IP+email: stops one machine grinding one account.
const LOGIN_ATTEMPT_LIMIT = 10;
// Per email regardless of source IP. X-Forwarded-For is client-supplied, so an
// attacker rotating that header would otherwise get unlimited attempts against
// a single account. Set higher so shared office IPs are not the binding limit.
const LOGIN_ACCOUNT_LIMIT = 30;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

export const authOptions: NextAuthOptions = {
  session: {
    strategy: 'jwt',
    maxAge: 8 * 60 * 60 // one working day
  },
  pages: {
    signIn: '/login'
  },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' }
      },
      async authorize(credentials, req) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const email = parsed.data.email.trim().toLowerCase();

        const ip =
          (req?.headers?.['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
          'unknown';
        const ipKey = `login:${ip}:${email}`;
        const accountKey = `login:${email}`;

        const ipLimit = checkRateLimit(ipKey, LOGIN_ATTEMPT_LIMIT);
        const limited = ipLimit.ok ? checkRateLimit(accountKey, LOGIN_ACCOUNT_LIMIT) : ipLimit;

        if (!limited.ok) {
          throw new Error(`Too many attempts. Try again in ${limited.retryAfterSec}s.`);
        }

        const failAttempt = () => {
          recordFailure(ipKey, LOGIN_WINDOW_MS);
          recordFailure(accountKey, LOGIN_WINDOW_MS);
        };

        const user = await prisma.user.findUnique({ where: { email } });

        if (!user) {
          await bcrypt.compare(parsed.data.password, DUMMY_HASH);
          failAttempt();
          return null;
        }

        const passwordValid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!passwordValid) {
          failAttempt();
          return null;
        }

        // PRD: deactivating an employee blocks login but retains all their history.
        // Checked after the password so a deactivated account is not revealed to
        // someone who does not already know the credentials.
        if (user.status === 'INACTIVE') {
          throw new Error('This account has been deactivated. Contact your administrator.');
        }

        // Successful sign-in clears the counters so normal use never accumulates.
        resetRateLimit(ipKey);
        resetRateLimit(accountKey);

        await logActivity({
          userId: user.id,
          action: 'LOGIN',
          module: 'auth',
          objectType: 'User',
          objectId: user.id,
          summary: `${user.name} logged in`
        });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role
        };
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      // Only present on initial sign-in; afterwards the claims ride along in the token.
      if (user) {
        token.userId = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.userId;
        session.user.role = token.role;
      }
      return session;
    }
  },
  secret: process.env.NEXTAUTH_SECRET
};
