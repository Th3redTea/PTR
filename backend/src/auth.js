// ======================
// auth.js
// Handles authentication for the Pentest Reporting Platform.
// We use Google OAuth 2.0 for login, short-lived JWT access tokens,
// and long-lived refresh tokens stored securely.
// ======================

// 1. Import required dependencies.
const passport = require('passport'); // Passport handles OAuth strategies.
const GoogleStrategy = require('passport-google-oauth20').Strategy; // Google OAuth 2.0 strategy for Passport.
const jwt = require('jsonwebtoken'); // Used to create and verify JWT access tokens.
const crypto = require('crypto'); // Used to generate secure random tokens and hashes.
const { PrismaClient } = require('@prisma/client'); // ORM to interact with PostgreSQL.
const prisma = new PrismaClient(); // Create a Prisma client instance.

// ------------------------------------------------------
// Function: signAccessToken
// Purpose: Create a short-lived JWT access token for a user.
// ------------------------------------------------------
function signAccessToken(user) {
  // Payload contains the `sub` (subject) claim set to the user ID.
  const payload = { sub: user.id };

  // Secret key from .env file.
  const secret = process.env.JWT_SECRET;

  // Token expiry in seconds (default: 900 = 15 minutes).
  const expiresIn = Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 900);

  // Create and return a signed JWT.
  return jwt.sign(payload, secret, { expiresIn });
}

// ------------------------------------------------------
// Function: issueRefreshToken
// Purpose: Create a long-lived refresh token for a user.
// ------------------------------------------------------
async function issueRefreshToken(userId) {
  // Generate a secure random token string.
  const raw = crypto.randomBytes(64).toString('hex');

  // Store only a hash of the token in the database (never the raw token).
  const hash = crypto.createHash('sha256').update(raw).digest('hex');

  // Calculate expiry date (default: 30 days from now).
  const days = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30);
  const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  // Save the refresh token hash in the database.
  await prisma.refreshToken.create({
    data: { userId, tokenHash: hash, expiresAt: expires }
  });

  // Return the raw token (to be sent to the client in a cookie) and its expiry.
  return { raw, expires };
}

// ------------------------------------------------------
// Function: rotateRefreshToken
// Purpose: Replace an old refresh token with a new one.
// ------------------------------------------------------
async function rotateRefreshToken(oldRaw, userId) {
  // Hash the old token to match the database entry.
  const oldHash = crypto.createHash('sha256').update(oldRaw).digest('hex');

  // Look for the old refresh token in the database.
  const existing = await prisma.refreshToken.findFirst({
    where: { userId, tokenHash: oldHash }
  });

  // If found, delete it to prevent reuse.
  if (existing) {
    await prisma.refreshToken.delete({ where: { id: existing.id } });
  }

  // Issue a brand new refresh token.
  return issueRefreshToken(userId);
}

// ------------------------------------------------------
// Function: setRefreshCookie
// Purpose: Send refresh token to client as a secure cookie.
// ------------------------------------------------------
function setRefreshCookie(res, token, expires) {
  res.cookie('rt', token, {
    httpOnly: true, // Cookie cannot be read via JavaScript (protects against XSS).
    secure: false,  // Set to true in production with HTTPS.
    sameSite: 'lax', // Helps protect against CSRF.
    expires // Cookie expiry matches refresh token expiry.
  });
}

// ------------------------------------------------------
// Function: clearRefreshCookie
// Purpose: Remove refresh token cookie from the client.
// ------------------------------------------------------
function clearRefreshCookie(res) {
  res.clearCookie('rt');
}

// ------------------------------------------------------
// Function: upsertUserFromProfile
// Purpose: Create or update a user based on Google profile data.
// ------------------------------------------------------
async function upsertUserFromProfile(provider, profile, accessToken, refreshToken) {
  // Extract user's email (Google must return an email for our app to work).
  const email = profile.emails?.[0]?.value?.toLowerCase();
  if (!email) throw new Error('Email is required from provider');

  // Look up the user by email in our database.
  let user = await prisma.user.findUnique({ where: { email } });

  // If no user exists, create one.
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: profile.displayName || null,
        avatarUrl: profile.photos?.[0]?.value || null
      }
    });

    // Create a default organization for the new user.
    const org = await prisma.organization.create({
      data: { name: `${profile.displayName || 'Org'}'s Org` }
    });

    // Make the new user the OWNER of that organization.
    await prisma.membership.create({
      data: { userId: user.id, orgId: org.id, role: 'OWNER' }
    });
  }

  // Link the Google account to this user in the accounts table.
  await prisma.account.upsert({
    where: {
      provider_providerAccountId: {
        provider,
        providerAccountId: profile.id
      }
    },
    update: { accessToken, refreshToken },
    create: {
      provider,
      providerAccountId: profile.id,
      accessToken,
      refreshToken,
      userId: user.id
    }
  });

  // Return the user object for the session.
  return user;
}

// ------------------------------------------------------
// Function: initPassport
// Purpose: Configure Google OAuth strategy for Passport.
// ------------------------------------------------------
function initPassport() {
  passport.use(new GoogleStrategy(
    {
      clientID: process.env.OAUTH_GOOGLE_CLIENT_ID, // From Google Cloud OAuth credentials.
      clientSecret: process.env.OAUTH_GOOGLE_CLIENT_SECRET, // From Google Cloud OAuth credentials.
      callbackURL: `${process.env.BASE_URL}/auth/google/callback` // URL Google redirects to after login.
    },
    // Verify callback: runs after Google authenticates the user.
    async (accessToken, refreshToken, profile, done) => {
      try {
        // Create or update user in our DB from Google profile data.
        const user = await upsertUserFromProfile(
          'google',
          profile,
          accessToken,
          refreshToken
        );
        // Finish authentication and pass the user object to Passport.
        return done(null, user);
      } catch (e) {
        // If something went wrong, pass the error to Passport.
        return done(e);
      }
    }
  ));
}

// Export functions so server.js can use them.
module.exports = {
  initPassport,
  signAccessToken,
  issueRefreshToken,
  rotateRefreshToken,
  setRefreshCookie,
  clearRefreshCookie
};
