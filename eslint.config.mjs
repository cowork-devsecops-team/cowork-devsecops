import js from "@eslint/js";
import tseslint from "typescript-eslint";
import security from "eslint-plugin-security";

export default [
  // [FIX : lint sous-projet web] web/ possède sa propre config ESLint et ses dépendances ; on l'exclut ici pour éviter le chargement de plugins absents de node_modules racine.
  { ignores: ["dist/**", "node_modules/**", "coverage/**", "web/**", "rules/no-exec-with-user-input.ts"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  security.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: { sourceType: "commonjs", globals: { module: "writable", require: "readonly", process: "readonly" } },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  {
    // Code des noeuds n8n : variables fournies par n8n ($input, $, $json).
    files: ["ai/n8n/code/**/*.js"],
    languageOptions: { sourceType: "script", parserOptions: { ecmaFeatures: { globalReturn: true } }, globals: { $input: "readonly", $: "readonly", $json: "readonly", URL: "readonly" } },
  },
    {
    // Script CI de tri IA : Node.js natif (fetch, process, console, setTimeout).
    files: ["ai/ci/**/*.mjs"],
    languageOptions: {
      sourceType: "module",
      globals: { process: "readonly", console: "readonly", fetch: "readonly", setTimeout: "readonly" },
    },
  },
];
