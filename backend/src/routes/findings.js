// ======================
// findings.js
// Purpose: Defines API endpoints for managing security findings
// within a given pentest project. Includes: list findings,
// create finding, update finding, delete finding — all with RBAC checks.
// ======================

// Import Prisma ORM client to talk to PostgreSQL
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient(); // Create a single Prisma client instance

// Import Zod for input validation
const { z } = require('zod');

// Import RBAC helper to check project access
const { canAccessProject } = require('../rbac');

// Export a function that receives `requireAuth` middleware
// This lets server.js inject authentication before these routes
module.exports = (requireAuth) => {
  // Create a new Express router instance
  const router = require('express').Router();

  // Apply authentication middleware to all routes in this file
  router.use(requireAuth);

  // ------------------------------
  // Zod schema: validation for creating a finding
  // ------------------------------
  const createSchema = z.object({
    projectId: z.string(),                                  // ID of the project the finding belongs to
    title: z.string().min(3),                               // Finding title (min length 3)
    severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']), // One of these severity levels
    cvss: z.number().optional(),                            // Optional CVSS score
    description: z.string(),                                // Description of the finding
    impact: z.string().optional(),                          // Optional impact statement
    likelihood: z.string().optional(),                      // Optional likelihood assessment
    reproduction: z.string().optional(),                    // Optional reproduction steps
    remediation: z.string().optional(),                     // Optional remediation guidance
    references: z.string().optional()                       // Optional references/links
  });

  // ------------------------------
  // GET /api/findings
  // List findings for a given project
  // ------------------------------
  router.get('/', async (req, res) => {
    // Step 1: Read projectId from query string (?projectId=...)
    const projectId = req.query.projectId;

    // Step 2: Require projectId parameter
    if (!projectId) {
      return res.status(400).json({ error: 'projectId required' });
    }

    // Step 3: Check if user has at least VIEWER access to this project
    if (!await canAccessProject(req.user.id, projectId, 'VIEWER')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 4: Fetch all findings for this project from the database
    const findings = await prisma.finding.findMany({
      where: { projectId },
      orderBy: { updatedAt: 'desc' } // Most recent first
    });

    // Step 5: Return the list of findings as JSON
    res.json(findings);
  });

  // ------------------------------
  // POST /api/findings
  // Create a new finding for a project (must be EDITOR+)
  // ------------------------------
  router.post('/', async (req, res) => {
    // Step 1: Validate incoming request body against schema
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors });
    }

    // Step 2: Check if user has at least EDITOR access to this project
    if (!await canAccessProject(req.user.id, parsed.data.projectId, 'EDITOR')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 3: Create the finding in the database
    const finding = await prisma.finding.create({
      data: {
        ...parsed.data,           // Spread the validated data
        authorId: req.user.id     // Track who created it
      }
    });

    // Step 4: Return HTTP 201 with the new finding
    res.status(201).json(finding);
  });

  // ------------------------------
  // PATCH /api/findings/:id
  // Update an existing finding (must be EDITOR+)
  // ------------------------------
  router.patch('/:id', async (req, res) => {
    // Step 1: Load the finding by ID
    const f = await prisma.finding.findUnique({
      where: { id: req.params.id }
    });

    // Step 2: If finding not found, return 404
    if (!f) {
      return res.status(404).json({ error: 'Not found' });
    }

    // Step 3: Check if user has at least EDITOR access to the finding’s project
    if (!await canAccessProject(req.user.id, f.projectId, 'EDITOR')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 4: Update finding in the database with provided fields
    const updated = await prisma.finding.update({
      where: { id: req.params.id },
      data: req.body
    });

    // Step 5: Return updated finding
    res.json(updated);
  });

  // ------------------------------
  // DELETE /api/findings/:id
  // Delete a finding (must be ADMIN+)
  // ------------------------------
  router.delete('/:id', async (req, res) => {
    // Step 1: Load the finding by ID
    const f = await prisma.finding.findUnique({
      where: { id: req.params.id }
    });

    // Step 2: If finding not found, return 404
    if (!f) {
      return res.status(404).json({ error: 'Not found' });
    }

    // Step 3: Check if user has at least ADMIN access to the finding’s project
    if (!await canAccessProject(req.user.id, f.projectId, 'ADMIN')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 4: Delete the finding from the database
    await prisma.finding.delete({
      where: { id: req.params.id }
    });

    // Step 5: Return success JSON
    res.json({ ok: true });
  });

  // Return the configured router so server.js can mount it
  return router;
};
