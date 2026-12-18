import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { auth, type SessionUser } from "../auth";

export type AppEnv = { Variables: { user: SessionUser | null } };

export const withSession = createMiddleware<AppEnv>(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  c.set("user", session?.user ?? null);
  await next();
});

export function requireUser(c: { get: (k: "user") => SessionUser | null }): SessionUser {
  const user = c.get("user");
  if (!user) throw new HTTPException(401, { message: "Sign in required" });
  return user;
}
