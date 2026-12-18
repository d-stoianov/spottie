import { HTTPException } from "hono/http-exception";
import { z } from "zod";

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const res = schema.safeParse(data);
  if (!res.success) throw new HTTPException(400, { message: z.prettifyError(res.error) });
  return res.data;
}
