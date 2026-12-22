/** Маршруты персонала (проход 6.3) одним входом для worker/index.ts: вернёт null, если адрес не относится к кабинету. */
import { handleStaffApi, type StaffDeps } from "./staff";
import { handleStaffAuth } from "./staff-auth";
import { serveStaffPage } from "./staff-page";

export async function handleStaff(request: Request, env: Env, url: URL, deps: StaffDeps): Promise<Response | null> {
  const path = url.pathname;
  if (path.startsWith("/api/staff/auth/")) return handleStaffAuth(request, env, url, deps);
  if (path === "/api/staff" || path.startsWith("/api/staff/")) return handleStaffApi(request, env, url, deps);
  if ((path === "/staff" || path.startsWith("/staff/")) && (request.method === "GET" || request.method === "HEAD")) {
    return serveStaffPage(request, env);
  }
  return null;
}
