import js from "@eslint/js";
import tseslint from "@typescript-eslint/eslint-plugin";
import tsParser from "@typescript-eslint/parser";
import security from "eslint-plugin-security";

const commonRules = {
  ...js.configs.recommended.rules,
  "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
  "no-undef": "off",
  "eqeqeq": ["warn", "always"],
  "no-var": "warn",
  "prefer-const": "warn",
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
  "no-script-url": "error",
  "no-debugger": "warn",
  "no-empty": "warn",
  "complexity": ["warn", 10],
  "max-depth": ["warn", 4],
  "max-params": ["warn", 5],
  "max-lines-per-function": ["warn", { max: 50, skipBlankLines: true, skipComments: true }],
  "security/detect-eval-with-expression": "error",
  "security/detect-non-literal-regexp": "warn",
  "security/detect-unsafe-regex": "error",
  "security/detect-child-process": "error",
  "security/detect-pseudoRandomBytes": "warn",
  "security/detect-possible-timing-attacks": "warn",
  "security/detect-new-buffer": "warn",
};

export default [
  {
    files: ["**/*.js", "**/*.jsx", "**/*.mjs", "**/*.cjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      security,
    },
    rules: commonRules,
  },
  {
    files: ["**/*.ts", "**/*.tsx", "**/*.mts", "**/*.cts"],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      "@typescript-eslint": tseslint,
      security,
    },
    rules: {
      ...commonRules,
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
];
