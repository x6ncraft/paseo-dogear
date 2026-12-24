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
