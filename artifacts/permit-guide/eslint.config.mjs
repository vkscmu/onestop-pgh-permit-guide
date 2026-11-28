import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Flags the standard fetch-on-mount pattern (session/config loading
      // here) as if it were always avoidable derived state; it isn't.
      "react-hooks/set-state-in-effect": "off",
      // The simulators moved over from the Vite app unchanged and predate these
      // React Compiler and JSX-text rules. Reported as warnings until they are
      // cleaned up page by page; new code should not add to them.
      "react-hooks/refs": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react/no-unescaped-entities": "warn",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "public/fonts/**"]),
]);

export default eslintConfig;
