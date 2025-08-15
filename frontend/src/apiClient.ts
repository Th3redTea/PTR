// ======================
// apiClient.ts
// Small typed HTTP client for the React app
// - In-memory access token (never persisted)
// - Auto refresh on 401 via /auth/refresh (HttpOnly cookie)
// - JSON helpers: get/post/patch/del
// - Domain helpers for Projects & Findings
// ======================

// -------- In-memory token --------
let accessToken: string | null = null;
export function setAccessToken(token: string | null) {
  accessToken = token;
}

// -------- Env --------
const API_BASE = import.meta.env.VITE_API_URL as string;

// -------- Error wrapper --------
export class ApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

// -------- Core request with auto-refresh --------
async function request(
  path: string,
  init: RequestInit & { json?: unknown } = {}
): Promise<Response> {
  const url = `${API_BASE}${path}`;

  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.json !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  let res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
    body: init.json !== undefined ? JSON.stringify(init.json) : (init.body as BodyInit | null),
  });

  if (res.status === 401) {
    const ok = await refreshAccessToken();
    if (ok) {
      const retryHeaders = { ...headers, Authorization: `Bearer ${accessToken}` };
      res = await fetch(url, {
        ...init,
        headers: retryHeaders,
        credentials: 'include',
        body: init.json !== undefined ? JSON.stringify(init.json) : (init.body as BodyInit | null),
      });
    }
  }

  return res;
}

async function refreshAccessToken(): Promise<boolean> {
  try {
    const r = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!r.ok) return false;
    const { accessToken: t } = (await r.json()) as { accessToken?: string };
    if (!t) return false;
    setAccessToken(t);
    return true;
  } catch {
    return false;
  }
}

// -------- JSON helpers --------
async function parseOrThrow(res: Response) {
  const text = await res.text();
  const body = text ? safeJson(text) : null;
  if (!res.ok) {
    const msg = (body as any)?.error || (body as any)?.message || res.statusText;
    throw new ApiError(String(msg), res.status, body);
  }
  return body;
}
function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function getJson<T>(path: string): Promise<T> {
  const res = await request(path, { method: 'GET' });
  return (await parseOrThrow(res)) as T;
}
export async function postJson<T>(path: string, json: unknown): Promise<T> {
  const res = await request(path, { method: 'POST', json });
  return (await parseOrThrow(res)) as T;
}
export async function patchJson<T>(path: string, json: unknown): Promise<T> {
  const res = await request(path, { method: 'PATCH', json });
  return (await parseOrThrow(res)) as T;
}
export async function delJson<T>(path: string): Promise<T> {
  const res = await request(path, { method: 'DELETE' });
  return (await parseOrThrow(res)) as T;
}

// ======================
// Domain types & helpers
// ======================

export type Project = {
  id: string;
  orgId: string;
  name: string;
  clientName?: string | null;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Finding = {
  id: string;
  projectId: string;
  title: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  status: 'OPEN' | 'IN_PROGRESS' | 'REMEDIATED' | 'RISK_ACCEPTED';
  createdAt: string;
  updatedAt: string;
};

// ----- Projects -----
export async function listProjects(): Promise<Project[]> {
  return getJson<Project[]>('/api/projects');
}

/**
 * Strict creator: requires orgId (matches backend schema).
 */
export type CreateProjectInput = {
  orgId: string;
  name: string;
  clientName?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
};
export async function createProject(input: CreateProjectInput): Promise<Project> {
  return postJson<Project>('/api/projects', input);
}

/**
 * Smart creator for your modal: tries to infer orgId from existing projects.
 * - If you already have any project, it uses that project's orgId.
 * - If none exist, throws an error asking for orgId (or to create one).
 */
export type CreateProjectSmartInput = {
  name: string;
  clientName?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
};
export async function createProjectSmart(input: CreateProjectSmartInput): Promise<Project> {
  // Try to infer orgId from current projects
  const projects = await listProjects();
  const inferredOrgId = projects[0]?.orgId;
  if (!inferredOrgId) {
    throw new ApiError(
      'No organization found. Please provide orgId to create a project.',
      400,
      null
    );
  }
  return createProject({ orgId: inferredOrgId, ...input });
}

// ----- Findings -----
export async function listFindings(projectId: string): Promise<Finding[]> {
  return getJson<Finding[]>(`/api/findings?projectId=${encodeURIComponent(projectId)}`);
}


// --- Organizations ---
export type Organization = { id: string; name: string; role?: 'OWNER'|'ADMIN'|'EDITOR'|'VIEWER' };

export async function listOrganizations(): Promise<Organization[]> {
  return getJson<Organization[]>('/api/orgs');
}

export async function createOrganization(name: string): Promise<Organization> {
  return postJson<Organization>('/api/orgs', { name });
}