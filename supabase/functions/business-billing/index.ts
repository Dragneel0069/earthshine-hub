import { createBillingHandler } from "./handler.ts";

Deno.serve(createBillingHandler((name: string) => Deno.env.get(name)));
