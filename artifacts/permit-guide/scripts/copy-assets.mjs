// Copies the PDF font and its license from node_modules into public/fonts so
// reference PDFs can load them from this app's own origin. The copies are
// generated (gitignored); the package version in the lockfile is the source.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const out = fileURLToPath(new URL("../public/fonts/", import.meta.url));
mkdirSync(out, { recursive: true });
copyFileSync(require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf"), out + "DejaVuSans.ttf");
copyFileSync(require.resolve("dejavu-fonts-ttf/LICENSE"), out + "DejaVu-LICENSE.txt");
