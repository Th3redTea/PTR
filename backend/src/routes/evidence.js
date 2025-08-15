// ======================
// evidence.js
// Purpose: API endpoints for uploading and downloading "evidence"
// files related to a specific finding.
// Evidence could be screenshots, logs, POC scripts, etc.
// All endpoints are protected with RBAC.
// ======================

// Import Prisma ORM client to talk to PostgreSQL
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient(); // Single Prisma client instance

// Import multer for handling file uploads
const multer = require('multer');

// Import path for handling filesystem paths
const path = require('path');

// Import fs for checking file existence before download
const fs = require('fs');

// Import RBAC helper to check if user can access the related project
const { canAccessProject } = require('../rbac');

// Configure multer to store uploaded files in the /uploads directory
// __dirname is the current folder (routes/), so we go up to project root
const upload = multer({
  dest: path.join(__dirname, '../../uploads') // Destination folder for uploads
});

// Export a function that takes `requireAuth` middleware
// This lets server.js inject authentication before these routes
module.exports = (requireAuth) => {
  // Create an Express router
  const router = require('express').Router();

  // Apply authentication middleware to all routes here
  router.use(requireAuth);

  // ------------------------------
  // POST /api/evidence/:findingId
  // Upload a file as evidence for a finding (must be EDITOR+ in that project)
  // ------------------------------
  router.post('/:findingId', upload.single('file'), async (req, res) => {
    // Step 1: Look up the finding by ID
    const finding = await prisma.finding.findUnique({
      where: { id: req.params.findingId }
    });

    // Step 2: If finding does not exist, return 404
    if (!finding) {
      return res.status(404).json({ error: 'Finding not found' });
    }

    // Step 3: Check RBAC — must be at least EDITOR on the finding’s project
    if (!await canAccessProject(req.user.id, finding.projectId, 'EDITOR')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 4: Create a DB record for the uploaded evidence
    // - req.file comes from multer and contains metadata about the uploaded file
    // - req.body.label can be used to store a human-readable label for the evidence
    const ev = await prisma.evidence.create({
      data: {
        findingId: finding.id,
        label: req.body.label || req.file.originalname, // Use provided label or filename
        path: req.file.filename,                        // Saved filename on disk
        mimeType: req.file.mimetype                     // e.g., "image/png"
      }
    });

    // Step 5: Return HTTP 201 with the evidence record
    res.status(201).json(ev);
  });

  // ------------------------------
  // GET /api/evidence/:id/download
  // Download an evidence file (must be VIEWER+ in that project)
  // ------------------------------
  router.get('/:id/download', async (req, res) => {
    // Step 1: Look up evidence by ID, including related finding
    const ev = await prisma.evidence.findUnique({
      where: { id: req.params.id },
      include: { finding: true } // We need finding.projectId for RBAC check
    });

    // Step 2: If no evidence found, return 404
    if (!ev) {
      return res.status(404).json({ error: 'Not found' });
    }

    // Step 3: Check RBAC — must be at least VIEWER on the finding’s project
    if (!await canAccessProject(req.user.id, ev.finding.projectId, 'VIEWER')) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Step 4: Construct the absolute file path on disk
    const filePath = path.join(__dirname, '../../uploads', ev.path);

    // Step 5: If the file no longer exists, return HTTP 410 Gone
    if (!fs.existsSync(filePath)) {
      return res.status(410).json({ error: 'File gone' });
    }

    // Step 6: Set the Content-Type header for the file
    res.type(ev.mimeType);

    // Step 7: Send the file as a download
    // - Second argument sets the filename shown to the browser/user
    res.download(filePath, ev.label || 'evidence');
  });

  // Return the configured router so server.js can mount it
  return router;
};
