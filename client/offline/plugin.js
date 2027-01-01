// Adds sw.js to the build, with the names of the files it keeps.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// formats that only old browsers ask for, and the page itself (kept as "/")
const LEFT_OUT = /\.(map|html|eot|woff)$|materialdesignicons.*\.ttf$/;

export function offlineApp() {
  return {
    name: "offline-app",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => !LEFT_OUT.test(name))
        .sort()
        .map((name) => `/${name}`);
      const entry = Object.values(bundle).find((file) => file.isEntry);
      const code = readFileSync(new URL("./sw.js", import.meta.url), "utf8");
      const version = createHash("sha256")
        .update(code + files.join() + (bundle["index.html"]?.source ?? ""))
        .digest("hex")
        .slice(0, 12);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: code
          .replace("__VERSION__", version)
          .replace("__ENTRY__", `/${entry.fileName}`)
          .replace('["__FILES__"]', JSON.stringify(files)),
      });
    },
  };
}
