import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

function resolveTsFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

function isTypeScriptFile(url) {
  return url.endsWith(".ts") || url.endsWith(".tsx");
}

function buildResolvedResult(url) {
  return isTypeScriptFile(url)
    ? { url, format: "module-typescript", shortCircuit: true }
    : { url, shortCircuit: true };
}

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(PROJECT_ROOT, "src", specifier.slice(2));
      const resolved = resolveTsFile(target);
      if (resolved) {
        return buildResolvedResult(resolved);
      }
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = path.resolve(parentDir, specifier);
      const resolved = resolveTsFile(target);
      if (resolved) {
        return buildResolvedResult(resolved);
      }
    }

    const next = nextResolve(specifier, context);
    if (next?.url && isTypeScriptFile(next.url) && !next.format) {
      return { ...next, format: "module-typescript" };
    }
    return next;
  },
});
