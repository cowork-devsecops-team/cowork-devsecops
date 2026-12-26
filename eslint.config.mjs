import js from "@eslint/js";
import tseslint from "typescript-eslint";
import security from "eslint-plugin-security";

export default [
  { ignores: ["dist/**", "node_modules/**", "coverage/**", "rules/no-exec-with-user-input.ts"] },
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
];
