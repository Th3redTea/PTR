// ======================
// orgs.js
// Purpose: list organizations the current user belongs to,
// and (optional) create a new org the user owns.
// ======================

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

module.exports = (requireAuth) => {
  const router = require('express').Router();
  router.use(requireAuth);

  // GET /api/orgs  -> all orgs for current user
  router.get('/', async (req, res) => {
    const memberships = await prisma.membership.findMany({
      where: { userId: req.user.id },
      select: { org: true, role: true }
    });
    // Flatten to { id, name, role }
    const orgs = memberships.map(m => ({
      id: m.org.id,
      name: m.org.name,
      role: m.role
    }));
    res.json(orgs);
  });

  // (Optional) POST /api/orgs  -> create a new org & set current user as OWNER
  router.post('/', async (req, res) => {
    const name = (req.body?.name || '').trim();
    if (name.length < 2) return res.status(400).json({ error: 'Name too short' });

    const org = await prisma.organization.create({ data: { name } });
    await prisma.membership.create({
      data: { orgId: org.id, userId: req.user.id, role: 'OWNER' }
    });
    res.status(201).json(org);
  });

  return router;
};
