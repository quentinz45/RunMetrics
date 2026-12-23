import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
await build({
  stdin: {
    contents: `import FitParser from "fit-file-parser";import Papa from "papaparse";import ICAL from "ical.js";import {unzipSync} from "fflate";export {FitParser,Papa,ICAL,unzipSync}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  globalName: "Readers",
  outfile: "readers.min.js",
});
writeFileSync(
  "LICENSE-readers.txt",
  [
    "fit-file-parser",
    "buffer",
    "base64-js",
    "ieee754",
    "papaparse",
    "ical.js",
    "fflate",
  ]
    .map((pkg) => {
      const root = "node_modules/" + pkg + "/";
      const { version } = JSON.parse(readFileSync(root + "package.json"));
      return (
        pkg +
        " " +
        version +
        " — source: https://registry.npmjs.org/" +
        pkg +
        "/-/" +
        pkg +
        "-" +
        version +
        ".tgz\n" +
        readFileSync(root + "LICENSE", "utf8")
      );
    })
    .join("\n\n"),
);

// Lazy-loaded PDF export, distributed locally with all dependency notices.
writeFileSync(
  "pdf.min.js",
  readFileSync("node_modules/pdf-lib/dist/pdf-lib.min.js"),
);
writeFileSync(
  "LICENSE-pdf",
  [
    ["pdf-lib", "LICENSE.md"],
    ["@pdf-lib/standard-fonts", "LICENSE.md"],
    ["@pdf-lib/upng", "LICENSE"],
    ["pako", "LICENSE"],
    ["tslib", "LICENSE.txt"],
  ]
    .map(
      ([pkg, path]) =>
        pkg + "\n" + readFileSync("node_modules/" + pkg + "/" + path, "utf8").replaceAll("\r\n", "\n").trimEnd(),
    )
    .join("\n\n"),
);
