import { getSupabaseAnonKey, getSupabaseUrl, type Env } from "./env";

export interface AuthenticatedAdmin {
  id: string;
  role: "admin" | "superadmin";
  accessToken: string;
}

export class ApiError extends Error {
  status: number;
  headers?: Record<string, string>;

  constructor(status: number, message: string, headers?: Record<string, string>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.headers = headers;
  }
}

export function jsonResponse(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
  });
}

export function handleApiError(error: unknown): Response {
  if (error instanceof ApiError) {
    return jsonResponse({ error: error.message }, error.status, error.headers);
  }
  const message = error instanceof Error ? error.message : "Internal server error.";
  return jsonResponse({ error: message }, 500);
}

function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("Authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = request.headers.get("Cookie");
  if (cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const [name, ...rest] = part.trim().split("=");
      if (name === "sb-access-token") {
        const value = decodeURIComponent(rest.join("=")).trim();
        if (value) return value;
      }
    }
  }

  return null;
}

export interface AuthenticatedUser {
  id: string;
  email?: string;
  accessToken: string;
}

export async function requireAuthenticatedUser(
  request: Request,
  env: Env,
): Promise<AuthenticatedUser> {
  const token = extractBearerToken(request);
  if (!token) {
    throw new ApiError(401, "Missing authentication token.");
  }

  const supabaseUrl = getSupabaseUrl(env);
  const anonKey = getSupabaseAnonKey(env);

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!userRes.ok) {
    throw new ApiError(401, "Invalid or expired authentication token.");
  }

  const authUser = (await userRes.json()) as { id?: string; email?: string };
  if (!authUser.id) {
    throw new ApiError(401, "Authenticated user not found.");
  }

  return {
    id: authUser.id,
    email: authUser.email,
    accessToken: token,
  };
}

export async function requireAdminUser(request: Request, env: Env): Promise<AuthenticatedAdmin> {
  const token = extractBearerToken(request);
  if (!token) {
    throw new ApiError(401, "Missing authentication token.");
  }

  const supabaseUrl = getSupabaseUrl(env);
  const anonKey = getSupabaseAnonKey(env);

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!userRes.ok) {
    throw new ApiError(401, "Invalid or expired authentication token.");
  }

  const authUser = (await userRes.json()) as { id?: string };
  if (!authUser.id) {
    throw new ApiError(401, "Authenticated user not found.");
  }

  const profileUrl = `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(authUser.id)}&select=id,role,approved`;
  const profileRes = await fetch(profileUrl, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY?.trim() || anonKey,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY?.trim() || token}`,
    },
  });

  if (!profileRes.ok) {
    throw new ApiError(403, "Unable to verify admin privileges.");
  }

  const profiles = (await profileRes.json()) as Array<{
    id: string;
    role: string;
    approved?: boolean;
  }>;
  const profile = profiles[0];

  if (!profile) {
    throw new ApiError(403, "User profile not found.");
  }

  const isSuperAdmin = profile.role === "superadmin";
  const isApprovedAdmin = profile.role === "admin" && profile.approved !== false;

  if (!isSuperAdmin && !isApprovedAdmin) {
    throw new ApiError(403, "Admin privileges required.");
  }

  return {
    id: profile.id,
    role: isSuperAdmin ? "superadmin" : "admin",
    accessToken: token,
  };
}
