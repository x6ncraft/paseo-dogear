// Display paths only. Keep the root and the last two components when possible.
export function shortPath(directory?: string | null) {
  const path = directory?.replace(/^\/Users\/[^/]+(?=\/|$)/, "~") ?? "";
  if (path.length <= 36) return path;
  const parts = path.split("/").filter(Boolean);
  const root = path.startsWith("/") ? "/" : parts.length > 1 ? parts.shift() + "/" : "";
  const tail = parts.slice(-2).join("/");
  if (parts.length > 2 && root.length + tail.length <= 34) return root + "…/" + tail;
  const points = Array.from(path);
  return points.slice(0, 9).join("") + "…" + points.slice(-24).join("");
}
