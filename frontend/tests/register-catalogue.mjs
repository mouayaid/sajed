import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Run the catalogue in Node using Next.js's server-side marker.
    if (specifier === "server-only") {
      return nextResolve("next/dist/compiled/server-only/empty.js", context);
    }

    if (specifier.startsWith("@/")) {
      const source = new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url);
      if (existsSync(source)) return nextResolve(source.href, context);
    }

    // Node's type stripping still requires explicit extensions for ESM imports.
    if (context.parentURL?.endsWith(".ts") && specifier.startsWith(".")) {
      const source = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(source)) {
        return { ...nextResolve(source.href, context), format: "module-typescript" };
      }
    }

    const resolution = nextResolve(specifier, context);
    return resolution.url.endsWith(".test.ts")
      ? { ...resolution, format: "module-typescript" }
      : resolution;
  },
});
