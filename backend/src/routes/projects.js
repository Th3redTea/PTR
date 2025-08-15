// ======================
// projects.js
// Purpose: Defines API endpoints to manage pentest projects.
// Includes: list projects, create project, get single project,
// update project, delete project — all with RBAC checks.
// ======================

// Import Prisma ORM client to talk to PostgreSQL
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient(); // Create a single Prisma client instance


// Import Zod for runtime data validation
const { z } = require('zod');

// Import our RBAC helper to check if a user can access a project
const { canAccessProject, hasOrgRoleOrAbove } = require('../rbac');

// Export a function that receives `requireAuth` middleware
// This allows the parent (server.js) to inject its auth middleware into this router
module.exports = (requireAuth) => {
  // Create a new Express router instance for these endpoints
  const router = require('express').Router();

  // Apply authentication middleware to ALL routes in this router
  router.use(requireAuth);

  // ------------------------------
  // GET /api/projects
  // Returns all projects visible to the logged-in user
  // ------------------------------
  router.get('/', async (req, res) => {
    // Step 1: Get all org memberships for the current user
    const memberships = await prisma.membership.findMany({
      where: { userId: req.user.id }
    });

    // Step 2: Extract just the organization IDs from those memberships
    const orgIds = memberships.map(m => m.orgId);

    // Step 3: Find all projects that belong to any of these organizations
    const projects = await prisma.project.findMany({
      where: { orgId: { in: orgIds } },        // Filter by allowed org IDs
      orderBy: { updatedAt: 'desc' }           // Most recently updated first
    });

    // Step 4: Return the list of projects as JSON
    res.json(projects);
  });

  // ------------------------------
  // POST /api/projects
  // Create a new project in an organization (must be at least EDITOR)
  // ------------------------------

  // Define schema for new project payload using Zod
  const createSchema = z.object({
    orgId: z.string().min(1, 'orgId is required'),
    name: z.string().min(3, 'name must be at least 3 characters'),
    clientName: z.string().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    description: z.string().optional()
  });

  router.post('/', async (req, res) => {
    // 1) Validate payload
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors });
    }
    const { orgId } = parsed.data;

    // 2) Ensure org exists (404 instead of leaking authorization info later)
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    // 3) Enforce EDITOR+ in that org
    const allowed = await hasOrgRoleOrAbove(req.user.id, orgId, 'EDITOR');
    if (!allowed) {
      return res.status(403).json({ error: 'Requires EDITOR or higher in this organization' });
    }

    // 4) Create the project
    const project = await prisma.project.create({ data: parsed.data });
    return res.status(201).json(project);
  });
  // ------------------------------
  // GET /api/projects/:id
  // Returns a single project (must be at least VIEWER in that project’s org)
  // ------------------------------
  router.get('/:id', async (req, res) => {
    // Step 1: Check RBAC permissions
    if (!await canAccessProject(req.user.id, req.params.id, 'VIEWER')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 2: Find the project in the database
    const project = await prisma.project.findUnique({
      where: { id: req.params.id }
    });

    // Step 3: If project not found, return 404
    if (!project) return res.status(404).json({ error: 'Not found' });

    // Step 4: Return project data
    res.json(project);
  });

  // ------------------------------
  // PATCH /api/projects/:id
  // Update an existing project (must be at least EDITOR)
  // ------------------------------
  router.patch('/:id', async (req, res) => {
    // Step 1: Check RBAC permissions
    if (!await canAccessProject(req.user.id, req.params.id, 'EDITOR')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 2: Update project with the provided fields in req.body
    const project = await prisma.project.update({
      where: { id: req.params.id },
      data: req.body
    });

    // Step 3: Return updated project object
    res.json(project);
  });

  // ------------------------------
  // DELETE /api/projects/:id
  // Delete a project (must be at least ADMIN in the project’s org)
  // ------------------------------
  router.delete('/:id', async (req, res) => {
    // Step 1: Check RBAC permissions
    if (!await canAccessProject(req.user.id, req.params.id, 'ADMIN')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 2: Delete the project from the database
    await prisma.project.delete({
      where: { id: req.params.id }
    });

    // Step 3: Return success JSON
    res.json({ ok: true });
  });

  // Return the configured router so server.js can mount it
  return router;
};
