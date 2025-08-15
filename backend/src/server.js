// ======================
// server.js
// Purpose: Bootstraps the Express API, wires up Google OAuth,
// issues JWT access tokens + HttpOnly refresh cookies,
// mounts protected CRUD routes, and starts the HTTP server.
// ======================

// Load environment variables from .env into process.env
require('dotenv').config();

// Import core libraries and middleware
const express = require('express');                 // Web framework
const cors = require('cors');                       // Cross-Origin Resource Sharing
const helmet = require('helmet');                   // Security HTTP headers
const cookieParser = require('cookie-parser');      // Parse cookies (refresh token lives here)
const rateLimit = require('express-rate-limit');    // Simple request rate limiting
const jwt = require('jsonwebtoken');                // Sign/verify JWT access tokens
const passport = require('passport');               // Authentication middleware (Google OAuth)

// Import Prisma to talk to the database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();                  // Create a single Prisma client instance

// Import our auth helpers (Google strategy, token utils)
const {
  initPassport,          // Registers Google OAuth strategy with Passport
  signAccessToken,       // Creates short-lived JWT access token
  issueRefreshToken,     // Creates long-lived refresh token + stores hash in DB
  rotateRefreshToken,    // Rotates (replaces) an existing refresh token
  setRefreshCookie,      // Sets the HttpOnly cookie 'rt' with refresh token
  clearRefreshCookie     // Clears the 'rt' cookie
} = require('./auth');

// Create the Express application
const app = express();

// Apply baseline security headers (X-DNS-Prefetch-Control, X-Frame-Options, etc.)
app.use(helmet());

// Parse JSON request bodies (limit helps avoid abuse)
app.use(express.json({ limit: '2mb' }));

// Parse cookies on incoming requests (for refresh token)
app.use(cookieParser());

// Configure CORS so the browser SPA can call the API and send cookies
app.use(cors({
  origin: process.env.FRONTEND_URL, // e.g., http://localhost:5173
  credentials: true                 // Allow cookies/Authorization headers to flow
}));

// Apply a simple rate limiter to all routes (defense-in-depth)
app.use(rateLimit({
  windowMs: 60 * 1000, // 1-minute window
  max: 120             // limit each IP to 120 requests per minute
}));

// Initialize Passport and register the Google OAuth strategy
initPassport();               // Setup GoogleStrategy using env vars + callback URL
app.use(passport.initialize()); // Attach Passport to Express

// ------------------------------
// Auth middleware: requireAuth
// ------------------------------
// Verifies the Authorization: Bearer <token> header and puts `req.user = { id }`
function requireAuth(req, res, next) {
  const auth = req.headers.authorization || '';   // Read the Authorization header (may be undefined)
  const parts = auth.split(' ');                  // Expect format "Bearer <token>"
  const token = parts.length === 2 ? parts[1] : null;
  if (!token) return res.status(401).json({ error: 'Missing token' }); // No token → unauthorized

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET); // Validate and decode the JWT
    req.user = { id: payload.sub };                            // Attach user id to the request
    return next();                                             // Continue to the handler
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });   // Bad/expired token → unauthorized
  }
}

// ------------------------------
// OAuth routes (Google only)
// ------------------------------

// 1) Kick off Google OAuth: redirects the browser to Google’s consent screen
app.get(
  '/auth/google',
  passport.authenticate('google', { scope: ['profile', 'email'] }) // Ask Google for profile + email
);

// 2) OAuth callback: Google redirects the user back here after consent
app.get(
  '/auth/google/callback',
  // First, let Passport validate the Google response (no server sessions)
  passport.authenticate('google', {
    session: false,                                            // We use JWTs, not server sessions
    failureRedirect: process.env.FRONTEND_URL + '/login?error=google' // If Google login fails
  }),
  // If successful, issue tokens and redirect back to the SPA
  async (req, res) => {
    const user = req.user;                                     // Set by Passport verify callback
    const accessToken = signAccessToken(user);                 // Short-lived JWT for API calls
    const { raw, expires } = await issueRefreshToken(user.id); // Long-lived refresh token
    setRefreshCookie(res, raw, expires);                       // Store refresh token in HttpOnly cookie

    // Send the access token back to the SPA using the URL hash (so it never hits server logs)
    res.redirect(`${process.env.FRONTEND_URL}/auth/callback#token=${accessToken}`);
  }
);

// 3) Refresh endpoint: rotates refresh token and returns a fresh access token
app.post('/auth/refresh', async (req, res) => {
  try {
    const oldRaw = req.cookies.rt;                               // Read refresh token from cookie
    if (!oldRaw) return res.status(401).json({ error: 'No refresh cookie' });

    const oldHash = require('crypto').createHash('sha256').update(oldRaw).digest('hex'); // Hash it
    const stored = await prisma.refreshToken.findFirst({ where: { tokenHash: oldHash } }); // Look up in DB
    if (!stored || stored.expiresAt < new Date()) {              // Missing or expired → unauthorized
      return res.status(401).json({ error: 'Expired refresh' });
    }

    const user = await prisma.user.findUnique({ where: { id: stored.userId } }); // Load the user
    const accessToken = signAccessToken(user);                    // New access token
    const { raw, expires } = await rotateRefreshToken(oldRaw, user.id); // Rotate refresh token
    setRefreshCookie(res, raw, expires);                          // Set the new cookie
    return res.json({ accessToken });                             // Send access token to client
  } catch (e) {
    return res.status(401).json({ error: 'Refresh failed' });     // Any error → unauthorized
  }
});

// 4) Logout: delete stored refresh token(s) and clear cookie
app.post('/auth/logout', async (req, res) => {
  const oldRaw = req.cookies.rt;                                  // Read existing cookie (if any)
  if (oldRaw) {
    const oldHash = require('crypto').createHash('sha256').update(oldRaw).digest('hex');
    await prisma.refreshToken.deleteMany({ where: { tokenHash: oldHash } }); // Invalidate in DB
  }
  clearRefreshCookie(res);                                        // Remove cookie from browser
  res.json({ ok: true });                                         // Acknowledge logout
});

// 5) Me: return minimal user profile; must be authenticated
app.get('/auth/me', requireAuth, async (req, res) => {
  // Select only safe fields to return to the client
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, email: true, name: true, avatarUrl: true }
  });
  res.json(user);                                                 // Send profile JSON
});

// ------------------------------
// Application API routes (protected)
// ------------------------------

// Mount the Projects routes; the route module returns an Express Router
app.use('/api/projects', require('./routes/projects')(requireAuth));

// Mount the Findings routes
app.use('/api/findings', require('./routes/findings')(requireAuth));

// Mount the Evidence routes (file uploads/downloads)
app.use('/api/evidence', require('./routes/evidence')(requireAuth));

// Simple liveness probe for Kubernetes/health checks
app.get('/healthz', (req, res) => res.json({ ok: true }));

// retrieve orgs
app.use('/api/orgs', require('./routes/orgs')(requireAuth));

// ------------------------------
// Start the HTTP server
// ------------------------------
app.listen(process.env.PORT || 4000, () => {
  // Log the effective port so you can see it started correctly
  console.log(`API listening on ${process.env.PORT || 4000}`);
});

/*
Notes for production hardening:
- Serve behind HTTPS and set `secure: true` in setRefreshCookie().
- Tighten CORS to your exact origin(s) only.
- Consider a Content Security Policy (CSP) at the reverse proxy.
- Run multiple API replicas behind a load balancer (stateless JWT design).
- Use PgBouncer for DB connection pooling; add indexes + pagination.
*/
