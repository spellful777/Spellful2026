import { APIError, createAuthMiddleware } from 'better-auth/api';
import { STARTER_AVATAR } from '@/lib/default-avatars';
import { signupEmailChoices } from '@/lib/signup-email-consent';
/**
 * BetterAuth Server Configuration
 *
 * Plugins enabled:
 *  - emailAndPassword (with email verification via OTP)
 *  - emailOTP (one-time code sent on signup / password reset)
 *  - twoFactor (TOTP authenticator app + SMS via Twilio)
 *  - socialProviders: Google, Apple
 */

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { twoFactor } from 'better-auth/plugins';

import { db } from '@/server/db/client';
import { eq, sql } from 'drizzle-orm';
import { isAutomatedQaEmail, isLegacyQaIdentity, qaPrivacy } from '@/server/lib/qa-privacy.js';
import { welcomeSpellbotMember } from '@/server/lib/spellbot-signup.js';
import { user, session, account, verification, twoFactorTable } from '@/server/db/schema';
import { getSecret } from '#airo/secrets';
import { getTrustedAuthOrigins } from './trusted-origins';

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

    user: {
      additionalFields: {
        spellbotSignupPending: { type: 'boolean', input: false, returned: false, required: false },
        isInternalQa: { type: 'boolean', input: false, returned: false, required: false },
        profileVisibility: { type: 'string', input: false, returned: false, required: false },
        discoverable: { type: 'boolean', input: false, returned: false, required: false },
        searchIndexed: { type: 'boolean', input: false, returned: false, required: false },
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

    trustedOrigins: getTrustedAuthOrigins(process.env),

    advanced: {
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
      // Minimum 12 characters — balances security with usability for a spiritual community platform
      minPasswordLength: 12,
    },

    emailVerification: {
      afterEmailVerification: async verified => {
        const { sendWelcomeEmail } = await import('@/server/lib/welcome-email.js');
        await import('@/server/lib/peer-metrics.js').then(m=>m.verifiedAt(verified.id)).catch(()=>{});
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
                `<strong style="display:block;text-align:center;font-size:32px;letter-spacing:0.18em;color:#F4D37D;background:#2B2140;border:1px solid #6D5893;border-radius:8px;padding:16px 8px;margin:8px 0 4px;">${otp}</strong>`,
                `This code expires in 10 minutes.`,
              ],
              footerNote: "If you didn't request this, you can safely ignore this email.",
            },
            'email-verification': {
              subject: 'Verify your Spellful email',
              heading: 'Confirm your email address',
              paragraphs: [
                `Welcome to Spellful. Enter the code below to verify your email address and activate your account.`,
                `<strong style="display:block;text-align:center;font-size:32px;letter-spacing:0.18em;color:#F4D37D;background:#2B2140;border:1px solid #6D5893;border-radius:8px;padding:16px 8px;margin:8px 0 4px;">${otp}</strong>`,
                `This code expires in 10 minutes.`,
              ],
              footerNote: "If you didn't create a Spellful account, you can safely ignore this email.",
            },
            'forget-password': {
              subject: 'Reset your Spellful password',
              heading: 'Reset your password',
              paragraphs: [
                `We received a request to reset the password for your Spellful account.`,
                `<strong style="display:block;text-align:center;font-size:32px;letter-spacing:0.18em;color:#F4D37D;background:#2B2140;border:1px solid #6D5893;border-radius:8px;padding:16px 8px;margin:8px 0 4px;">${otp}</strong>`,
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
        expiresIn: 600, // 10 minutes
        sendVerificationOnSignUp: true,
      }),

      twoFactor({
        issuer: 'Spellful',
        // SMS OTP via Twilio — only active when secrets are configured
        otpOptions: {
          async sendOTP({ user: u, otp }) {
            const twilioSid = getSecret('TWILIO_ACCOUNT_SID');
            const twilioToken = getSecret('TWILIO_AUTH_TOKEN');
            const twilioFrom = getSecret('TWILIO_PHONE_NUMBER');
            if (!twilioSid || !twilioToken || !twilioFrom) return; // SMS not configured — TOTP only
            const twilio = await import('twilio');
            const client = twilio.default(twilioSid as string, twilioToken as string);
            const phone = (u as { phoneNumber?: string }).phoneNumber;
            if (!phone) return;
            await client.messages.create({
              body: `Your Spellful 2FA code: ${otp}. Expires in 10 minutes.`,
              from: twilioFrom as string,
              to: phone,
            });
          },
        },
      }),
    ],

    // ── Database Hooks — server-side lifecycle events ────────────────────────
    hooks: {
      before: createAuthMiddleware(async ctx => {
        if (ctx.path === '/update-user' && ctx.body?.image !== undefined) {
          throw new APIError('BAD_REQUEST', { message: 'Choose a witch hat or upload a photo in your profile.' });
        }
      }),
    },
    databaseHooks: {
      // A later session retries a welcome interrupted during account creation.
      session: { create: {
        // The two-factor plugin only challenges password sign-in. An email code must not go around it.
        // This runs after the code is verified, so it reveals nothing to someone guessing addresses.
        before: async (created, ctx) => {
          if (ctx?.path !== '/sign-in/email-otp') return;
          const [member] = await db.select({ enabled: user.twoFactorEnabled }).from(user).where(eq(user.id, created.userId)).limit(1);
          if (member?.enabled) throw new APIError('FORBIDDEN', { code: 'PASSWORD_REQUIRED', message: 'This account uses two-factor sign-in. Please sign in with your password.' });
        },
        after: async session => { await welcomeSpellbotMember(session.userId); } } },
      user: {
        create: {
          before: async createdUser => ({ data: { ...createdUser, image: STARTER_AVATAR.src, spellbotSignupPending: true,
            ...(isAutomatedQaEmail(createdUser.email) || isLegacyQaIdentity(createdUser.name, null) ? { isInternalQa: true, ...qaPrivacy } : {}) } }),
          after: async (createdUser, ctx) => {
            // Also enforce the fixture privacy state before any welcome delivery.
            if (isAutomatedQaEmail(createdUser.email) || isLegacyQaIdentity(createdUser.name, null)) {
              await db.update(user).set({ isInternalQa: true, ...qaPrivacy }).where(eq(user.id, createdUser.id));
            }
            await welcomeSpellbotMember(createdUser.id);
            if (ctx?.path === '/sign-up/email') {
              const choices = signupEmailChoices(ctx.body?.marketingConsent);
              if (choices.length) {
                const rows = choices.map(({ id, consented }) => sql`(${createdUser.id}, ${id}, ${consented}, 'signup', '1.1')`);
                await db.execute(sql`INSERT INTO marketing_consent (user_id, category, consented, source, version)
                  VALUES ${sql.join(rows, sql`, `)}`);
              }
            }
            // For OAuth providers, the user is created already-verified.
            // Queue the welcome email server-side without depending on the browser.
            if (createdUser.emailVerified) {
              const { sendWelcomeEmail } = await import('@/server/lib/welcome-email.js');
              if(createdUser.emailVerified) await import('@/server/lib/peer-metrics.js').then(m=>m.verifiedAt(createdUser.id)).catch(()=>{});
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
