import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const windows = process.platform === "win32";
const [how = "dev", ...more] = process.argv.slice(2);
const settings = join(root, ".env");
if (existsSync(settings)) process.loadEnvFile(settings);

function run(command, args, quiet = false) {
  const shell = windows && command === "pnpm";
  try {
    return execFileSync(command, shell ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args, {
      cwd: root,
      shell,
      stdio: quiet ? ["ignore", "pipe", "inherit"] : "inherit",
      maxBuffer: 1 << 28,
    });
  } catch (e) {
    process.exit(e.status ?? 1);
  }
}

const aim = more.includes("--target") ? more[more.indexOf("--target") + 1] : null;
const release = how === "build" && !more.includes("--debug");
run("cargo", [
  ...["build", "-p", "zt-engine", "--bin", "zt-engine"],
  ...(release ? ["--release"] : []),
  ...(aim ? ["--target", aim] : []),
]);
if (how === "dev") {
  run("pnpm", ["exec", "tauri", "dev", ...more]);
} else {
  const { target_directory: target } = JSON.parse(
    run("cargo", ["metadata", "--no-deps", "--format-version", "1"], true),
  );
  const triple = aim ?? /host: (.+)/.exec(run("rustc", ["-vV"], true))[1].trim();
  const end = windows ? ".exe" : "";
  const place = join(target, "beside");
  mkdirSync(place, { recursive: true });
  copyFileSync(
    join(target, aim ?? "", release ? "release" : "debug", `zt-engine${end}`),
    join(place, `zt-engine-${triple}${end}`),
  );
  const config = join(place, "bundle.json");
  writeFileSync(config, JSON.stringify({ bundle: { externalBin: [join(place, "zt-engine")] } }));
  run("pnpm", ["exec", "tauri", "build", "--config", config, ...more]);
}
