import { defineConfig } from "eslint/config";
import tseslint from "@electron-toolkit/eslint-config-ts";
import eslintConfigPrettier from "@electron-toolkit/eslint-config-prettier";
import eslintPluginVue from "eslint-plugin-vue";
import vueParser from "vue-eslint-parser";
import conv from "./eslint-rules/conventions.mjs";

export default defineConfig(
  { ignores: ["**/node_modules", "**/dist", "**/out"] },
  tseslint.configs.recommended,
  eslintPluginVue.configs["flat/recommended"],
  {
    files: ["**/*.vue"],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
        extraFileExtensions: [".vue"],
        parser: tseslint.parser,
      },
    },
  },
  {
    files: ["**/*.{ts,mts,tsx,vue}"],
    rules: {
      "vue/require-default-prop": "off",
      "vue/multi-word-component-names": "off",
      "vue/block-lang": [
        "error",
        {
          script: {
            lang: "ts",
          },
        },
      ],
    },
  },
  {
    files: ["eslint-rules/**"],
    rules: { "@typescript-eslint/explicit-function-return-type": "off" },
  },

  // docs/conventions.md → eslint-rules/conventions.mjs
  {
    files: ["src/**/*.{ts,vue}"],
    plugins: { conv },
    rules: { "conv/no-numeric-ids": "error" },
  },
  {
    files: ["src/main/**/*.ts"],
    plugins: { conv },
    rules: {
      "conv/no-bare-throw": "error",
      "conv/exhaustive-type-switch": "error",
      "conv/no-magic-channels": "error",
    },
  },
  {
    files: ["src/main/application/ports/*.repository.ts"],
    plugins: { conv },
    rules: { "conv/repository-methods": "error" },
  },
  {
    files: ["src/main/adapters/database/**/*.ts"],
    plugins: { conv },
    rules: { "conv/no-db-generated-ids": "error" },
  },
  {
    files: ["src/main/adapters/**/*.ts"],
    plugins: { conv },
    rules: { "conv/no-error-class-in-adapters": "error" },
  },
  {
    files: ["src/main/application/use-cases/**/*.ts"],
    plugins: { conv },
    rules: { "conv/use-case-methods": "error" },
  },
  {
    files: ["src/main/application/**/*.ts"],
    ignores: ["src/main/application/use-cases/lights/control-lights.ts"],
    plugins: { conv },
    rules: { "conv/single-dmx-writer": "error" },
  },
  eslintConfigPrettier,
);
