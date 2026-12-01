import { APIError, createAuthMiddleware, isAPIError } from 'better-auth/api';
import { STARTER_AVATAR } from '@/lib/default-avatars';
/**
 * BetterAuth Server Configuration
 *
 * Plugins enabled:
 *  - emailAndPassword (with email verification via OTP)
 *  - emailOTP (one-time code sent on signup / password reset)
 *  - twoFactor (TOTP authenticator app + single-use backup codes)
 *  - socialProviders: Google, Apple
 */

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { twoFactor } from 'better-auth/plugins';

import { db } from '@/server/db/client';
import { sql } from 'drizzle-orm';
import { welcomeSpellbotMember } from '@/server/lib/spellbot-signup.js';
import { user, session, account, verification, twoFactorTable } from '@/server/db/schema';
import { getSecret } from '#airo/secrets';
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '@/lib/password-policy';
import { getTrustedAuthOrigins } from '@/server/lib/request-security';
import { enforceAccountSecurityBeforeAuth, recordAccountSecurityAfterAuth } from '@/server/lib/account-security-auth';
import { enforceCredentialSecurityBeforeAuth, checkVerifiedSignInPassword, completeVerifiedPasswordReset } from '@/server/lib/credential-security';

let _auth: ReturnType<typeof createAuth> | null = null;

export function getAuth(): ReturnType<typeof createAuth> {
  _auth ??= createAuth();
  return _auth;
}

function createAuth() {
  const authSecret = getSecret('BETTER_AUTH_SECRET');
  if (!authSecret || typeof authSecret !== 'string') {
    throw new Error('BETTER_AUTH_SECRET is not set or invalid — run requestSecrets() first');
  }

  if (!db) {
    throw new Error('Database not configured. Install the database skill first, then configure auth.');
  }

  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL ?? 'https://spellful.com',

    database: drizzleAdapter(db, {
      provider: 'mysql',
      schema: { user, session, account, verification, twoFactor: twoFactorTable },
    }),

    secret: authSecret,

    // Provider-handled failures never reach Express's error sanitizer. Supplying
    // this callback suppresses Better Auth's fallback logging of raw exceptions.
    onAPIError: {
      onError(error) {
        console.error(JSON.stringify({
          event: 'auth.provider.error',
          status: isAPIError(error) ? error.statusCode : 500,
        }));
      },
    },
    logger: {
      level: 'warn',
      // Other provider logs can include request content in messages or args.
      // Keep their severity without forwarding either payload to the log sink.
      log(level) {
        const record = JSON.stringify({ event: 'auth.provider.log', level });
        if (level === 'error') console.error(record);
        else console.warn(record);
      },
    },

    user: {
      additionalFields: {
        spellbotSignupPending: { type: 'boolean', input: false, returned: false, required: false },
        passwordResetRequired: { type: 'boolean', input: false, returned: false, defaultValue: false },
        isAdmin: {
          type: 'boolean',
          defaultValue: false,
          input: false,
          returned: true,
        },
        // Set on account creation, including social sign-up. Migrated members keep the database default.
        memberTourPending: { type: 'boolean', defaultValue: true, input: false, returned: true },
        // No defaultValue — must be NULL until the user sets one.
        // An empty-string default causes ER_DUP_ENTRY on the unique index
        // when a second user signs up before choosing a username.
        username: { type: 'string', input: false, returned: true },
        avatarPreset: { type: 'string', input: false, returned: true },
        platformRole: { type: 'string', defaultValue: 'member', input: false, returned: true },
        accountType: { type: 'string', defaultValue: 'community_member', input: false, returned: true },
        // Birth data is sensitive — not returned in session; fetch via profile API only
        birthDate: { type: 'string', defaultValue: '', input: true, returned: false },
        birthTime: { type: 'string', defaultValue: '', input: true, returned: false },
        birthLocation: { type: 'string', defaultValue: '', input: true, returned: false },
        sunSign: { type: 'string', defaultValue: '', input: true, returned: true },
        moonSign: { type: 'string', defaultValue: '', input: true, returned: true },
        risingSign: { type: 'string', defaultValue: '', input: true, returned: true },
        hideOnlineStatus: { type: 'boolean', defaultValue: false, input: false, returned: true },
      },
    },

    trustedOrigins: getTrustedAuthOrigins,
    session: { freshAge: 5 * 60, cookieCache: { enabled: false } },
    rateLimit: {
      enabled: true, window: 60, max: 100,
      customRules: { '/get-session': false, '/sign-in/email': { window: 60, max: 10 }, '/two-factor/*': { window: 60, max: 15 } },
    },

    advanced: {
      // The Express adapter overwrites this using trusted-proxy-aware req.ip.
      ipAddress: { ipAddressHeaders: ['x-spellful-client-ip'] },
      defaultCookieAttributes: process.env.AIRO_PREVIEW === 'true'
        ? {
            // Preview iframe requires cross-site cookies
            sameSite: 'none' as const,
            secure: true,
            partitioned: true,
          }
        : {
            // Production: strict cookie security
            httpOnly: true,
            secure: true,
            sameSite: 'lax' as const,
          },
    },

    // ── Email / Password ──────────────────────────────────────────────────────
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      // The shared policy counts Unicode code points; the provider counts UTF-16.
      maxPasswordLength: PASSWORD_MAX_LENGTH * 2,
      revokeSessionsOnPasswordReset: true,
      onPasswordReset: async ({ user: resetUser }) => { await completeVerifiedPasswordReset(resetUser.id, resetUser.email); },
    },

    emailVerification: {
      afterEmailVerification: async verified => {
        const { sendWelcomeEmail } = await import('@/server/lib/welcome-email.js');
        await sendWelcomeEmail(verified.id);
      },
    },

    // ── Email OTP — verification on signup & password reset ──────────────────
    plugins: [
      emailOTP({
        async sendVerificationOTP({ email, otp, type }) {
          const { sendEmail } = await import('@/server/lib/send-email.js');
          const { buildEmailHtml, buildEmailText } = await import('@/server/lib/email-template.js');

          const configs = {
            'sign-in': {
              subject: 'Your Spellful sign-in code',
              heading: 'Your sign-in code',
              paragraphs: [
                `Use the code below to sign in to your Spellful account.`,
                `<strong style="display:block;text-align:center;font-size:32px;letter-spacing:0.18em;color:#111111;margin:8px 0 4px;">${otp}</strong>`,
                `This code expires in 10 minutes.`,
              ],
              footerNote: "If you didn't request this, you can safely ignore this email.",
            },
            'email-verification': {
              subject: 'Verify your Spellful email',
              heading: 'Confirm your email address',
              paragraphs: [
                `Welcome to Spellful. Enter the code below to verify your email address and activate your account.`,
                `<strong style="display:block;text-align:center;font-size:32px;letter-spacing:0.18em;color:#111111;margin:8px 0 4px;">${otp}</strong>`,
                `This code expires in 10 minutes.`,
              ],
              footerNote: "If you didn't create a Spellful account, you can safely ignore this email.",
            },
            'forget-password': {
              subject: 'Reset your Spellful password',
              heading: 'Reset your password',
              paragraphs: [
                `We received a request to reset the password for your Spellful account.`,
                `<strong style="display:block;text-align:center;font-size:32px;letter-spacing:0.18em;color:#111111;margin:8px 0 4px;">${otp}</strong>`,
                `This code expires in 10 minutes.`,
              ],
              footerNote: "If you didn't request a password reset, you can safely ignore this email.",
            },
          } as const;

          const cfg = configs[type as keyof typeof configs] ?? configs['sign-in'];

          await sendEmail({
            to: email,
            subject: cfg.subject,
            html: buildEmailHtml({ heading: cfg.heading, paragraphs: [...cfg.paragraphs], footerNote: cfg.footerNote }),
            text: buildEmailText({ heading: cfg.heading, paragraphs: [...cfg.paragraphs].map(p => p.replace(/<[^>]+>/g, '')), footerNote: cfg.footerNote }),
          });
        },
        otpLength: 6,
        storeOTP: 'hashed',
        allowedAttempts: 5,
        expiresIn: 600, // 10 minutes
        sendVerificationOnSignUp: true,
      }),

      twoFactor({
        issuer: 'Spellful',
        allowPasswordless: true,
        skipVerificationOnEnable: false,
        backupCodeOptions: { storeBackupCodes: 'encrypted' },
        accountLockout: { enabled: true, maxFailedAttempts: 10, durationSeconds: 900 },
      }),
    ],

    // ── Database Hooks — server-side lifecycle events ────────────────────────
    hooks: {
      before: createAuthMiddleware(async ctx => {
        await enforceAccountSecurityBeforeAuth(ctx);
        await enforceCredentialSecurityBeforeAuth(ctx);
        if (ctx.path === '/update-user' && ctx.body?.image !== undefined) {
          throw new APIError('BAD_REQUEST', { message: 'Choose a witch hat or upload a Plus photo in your profile.' });
        }
      }),
      after: createAuthMiddleware(async ctx => { await recordAccountSecurityAfterAuth(ctx); }),
    },
    databaseHooks: {
      // A later session retries a welcome interrupted during account creation.
      session: { create: {
        before: async (createdSession, ctx) => {
          if (ctx?.path === '/sign-in/email' && typeof ctx.body?.password === 'string') {
            await checkVerifiedSignInPassword(createdSession.userId, ctx.body.password,
              typeof ctx.body.email === 'string' ? ctx.body.email : undefined);
          }
          return { data: createdSession };
        },
        after: async session => { await welcomeSpellbotMember(session.userId); },
      } },
      user: {
        create: {
          before: async createdUser => ({ data: { ...createdUser, image: STARTER_AVATAR.src, spellbotSignupPending: true } }),
          after: async (createdUser, ctx) => {
            await welcomeSpellbotMember(createdUser.id);
            const consent = ctx?.path === '/sign-up/email' && ctx.body?.marketingConsent;
            if (consent && typeof consent === 'object') {
              const choices = ['birthday', 'moon_seasonal', 'community'].filter(key => typeof consent[key] === 'boolean');
              if (choices.length) {
                const rows = choices.map(key => sql`(${createdUser.id}, ${key}, ${consent[key]}, 'signup', '1.0')`);
                await db.execute(sql`INSERT INTO marketing_consent (user_id, category, consented, source, version)
                  VALUES ${sql.join(rows, sql`, `)}`);
              }
            }
            // For OAuth providers, the user is created already-verified.
            // Queue the welcome email server-side without depending on the browser.
            if (createdUser.emailVerified) {
              const { sendWelcomeEmail } = await import('@/server/lib/welcome-email.js');
              await sendWelcomeEmail(createdUser.id);
            }
          },
        },
      },
    },

    // ── Social Providers ──────────────────────────────────────────────────────
    socialProviders: {
      ...(getSecret('GOOGLE_CLIENT_ID') && getSecret('GOOGLE_CLIENT_SECRET') ? {
        google: {
          clientId: getSecret('GOOGLE_CLIENT_ID') as string,
          clientSecret: getSecret('GOOGLE_CLIENT_SECRET') as string,
        },
      } : {}),
      ...(getSecret('APPLE_CLIENT_ID') && getSecret('APPLE_CLIENT_SECRET') ? {
        apple: {
          clientId: getSecret('APPLE_CLIENT_ID') as string,
          clientSecret: getSecret('APPLE_CLIENT_SECRET') as string,
        },
      } : {}),
    },
  });
}

export type Session = ReturnType<typeof getAuth>['$Infer']['Session'];
export type User = ReturnType<typeof getAuth>['$Infer']['Session']['user'];
