import { handler } from "./handler.ts";

Deno.serve((req: Request) =>
  handler(req, (name: string) => Deno.env.get(name)),
);
