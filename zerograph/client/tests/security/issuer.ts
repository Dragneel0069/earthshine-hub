import { handle } from "../../supabase/functions/issue-inventory/handler.ts";
Deno.serve({ hostname: "127.0.0.1", port: 58423 }, handle);
