import type { PluginServerContext } from "@getpaseo/plugin/server";
import { board } from "./shared/board";

export default function register(server: PluginServerContext) {
  server.registerSettings(board);
  return () => {};
}
