// ======================
// rbac.js
// Purpose: This file defines helper functions to check whether a user
// has permission to perform an action on a given project.
// It works with organization-level roles (OWNER, ADMIN, EDITOR, VIEWER)
// stored in the Membership table.
// ======================

// Import Prisma ORM client to query the database
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient(); // Create a Prisma client instance



/**
 * Function: canAccessProject
 * --------------------------
 * Checks if a user has at least a given role for a specific project.
 *
 * @param {string} userId  - The ID of the user making the request.
 * @param {string} projectId - The ID of the project they want to access.
 * @param {string} minRole - The minimum role required (default: 'VIEWER').
 * @returns {boolean} - True if the user has the required role or higher, false otherwise.
 */
async function canAccessProject(userId, projectId, minRole = 'VIEWER') {
  // Step 1: Find the project in the database, including its organization
  const project = await prisma.project.findUnique({
    where: { id: projectId }, // Find project by ID
    include: { org: true }    // Also fetch the related organization object
  });

  // Step 2: If the project does not exist, access is denied
  if (!project) return false;

  // Step 3: Check if the user is a member of the organization that owns this project
  const member = await prisma.membership.findFirst({
    where: { userId, orgId: project.orgId } // Look for membership linking user to the project's org
  });

  // Step 4: If the user is not a member, access is denied
  if (!member) return false;

  // Step 5: Define the hierarchy of roles from lowest to highest privilege
  const ranks = {
    VIEWER: 1,  // Can read project data
    EDITOR: 2,  // Can edit findings, but not manage roles
    ADMIN: 3,   // Can manage settings, findings, and members
    OWNER: 4    // Full control, including deleting the org
  };

  // Step 6: Compare the user's role rank to the required role rank
  // If the user's rank is greater or equal to the required rank, they have access
  return ranks[member.role] >= ranks[minRole];
}

/**
 * Check if a user has at least `minRole` in an organization.
 * minRole: 'VIEWER' | 'EDITOR' | 'ADMIN' | 'OWNER'
 */
async function hasOrgRoleOrAbove(userId, orgId, minRole = 'VIEWER') {
  const member = await prisma.membership.findFirst({
    where: { userId, orgId }
  });
  if (!member) return false;

  const ranks = { VIEWER: 1, EDITOR: 2, ADMIN: 3, OWNER: 4 };
  return ranks[member.role] >= ranks[minRole];
}

async function canAccessProject(userId, projectId, minRole = 'VIEWER') {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { org: true }
  });
  if (!project) return false;
  return hasOrgRoleOrAbove(userId, project.orgId, minRole);
}

// Export the function so it can be used in route files
module.exports = { hasOrgRoleOrAbove, canAccessProject };

