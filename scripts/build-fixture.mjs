import fs from "node:fs/promises";
import { constants } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

export async function buildFixture() {
  const source = process.cwd();
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "gloamweald-content-"));
  const entries = (await fs.readdir(source)).filter((name) => /\.html$|\.css$|\.js$|^_/.test(name));
  for (const name of ["content", "scripts", "src", "templates", "assets", "schemas", "package.json", ...entries]) {
    await fs.cp(path.join(source, name), path.join(root, name), { recursive: true, mode: constants.COPYFILE_FICLONE });
  }
  await fs.symlink(path.join(source, "node_modules"), path.join(root, "node_modules"), "junction");
  const edit = async (file, update) => {
    const filename = path.join(root, file);
    const old = JSON.parse(await fs.readFile(filename, "utf8"));
    await fs.writeFile(filename, JSON.stringify(update(old), null, 2));
  };
  const write = (file, data) => fs.writeFile(path.join(root, file), typeof data === "string" ? data : JSON.stringify(data, null, 2));
  const run = (...options) => spawnSync(process.execPath, ["scripts/build.mjs", ...options], { encoding: "utf8", cwd: root });
  const output = (file) => fs.readFile(path.join(root, "dist", file), "utf8");
  const dispose = () => fs.rm(root, { recursive: true, force: true });
  return { root, edit, write, run, output, dispose };
}
