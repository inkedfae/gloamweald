// Content JSON uses literal filenames. Escape each segment, preserving the directory separators.
export function assetUrl(filename) {
  return String(filename).split("/").map(encodeURIComponent).join("/");
}
