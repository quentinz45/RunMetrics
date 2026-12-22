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
