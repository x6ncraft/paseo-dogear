import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const board = defineSettings({
  id: "decisions",
  version: 1,
  scope: "host",
  schema: z.object({
    items: z
      .record(
        z.string(),
        z.object({
          prompt: z.string().nullable(),
          until: z.number().nullable(),
          error: z.boolean(),
        }),
      )
      .default({}),
  }),
});

// Group visibility is a layout preference. Each device can use a different default per tab.
export const workspaceVisibility = defineSettings({
  id: "hide-empty",
  version: 1,
  scope: "device",
  schema: z.object({
    inbox: z.boolean().default(true),
    running: z.boolean().default(true),
    later: z.boolean().default(true),
    done: z.boolean().default(true),
  }),
});
