import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { origins } from "./state.ts";

export const board = defineSettings({
  id: "decisions",
  version: 1,
  scope: "host",
  schema: z.object({
    order: z.array(z.string()).default([]),
    groupOrder: z.array(z.string()).default([]),
    items: z
      .record(
        z.string(),
        z.object({
          origin: z.enum(origins).optional(),
          prompt: z.string().nullable(),
          attention: z.string().nullable().optional(),
          until: z.number().nullable(),
          error: z.boolean(),
        }),
      )
      .default({}),
  }),
});

// Keep the original device document id. Legacy per-lane booleans are ignored.
export const display = defineSettings({
  id: "hide-empty",
  version: 1,
  scope: "device",
  schema: z.object({
    grouping: z.enum(["byWorkspace", "byProject", "noGrouping"]).default("byWorkspace"),
    sort: z.enum(["queued", "recent", "manual"]).default("queued"),
    host: z.string().default(""),
    helpers: z.boolean().default(false),
  }),
});
export type Display = z.infer<typeof display.schema>;
