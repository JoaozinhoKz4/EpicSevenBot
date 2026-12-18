// Lint do frontend. A regra principal do padrão de UI: nada de estilo inline (style={{...}}).
// Estilo vai em CSS Modules / tokens (src/ui/tokens.css). A única exceção é src/ui/ProgressBar,
// onde a largura da barra é um valor calculado em tempo de execução.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import prettier from "eslint-config-prettier";
import globals from "globals";

export default tseslint.config(
  // public/ tem bibliotecas de terceiros já minificadas (spine-player).
  { ignores: ["dist", "public"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { react, "react-hooks": reactHooks },
    settings: { react: { version: "detect" } },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "off",
      // O código ainda usa any em muitos lugares; os tipos entram nas etapas 7 e 8.
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      // Estilo inline é erro, tanto em elementos (<div style>) quanto em componentes (<Foo style>).
      "react/forbid-dom-props": [
        "error",
        { forbid: [{ propName: "style", message: "Use classes (CSS Modules/tokens) em vez de estilo inline." }] },
      ],
      "react/forbid-component-props": [
        "error",
        { forbid: [{ propName: "style", message: "Use classes (CSS Modules/tokens) em vez de estilo inline." }] },
      ],
    },
  },
  {
    files: ["src/ui/ProgressBar.tsx"],
    rules: { "react/forbid-dom-props": "off", "react/forbid-component-props": "off" },
  },
  // Por último: desliga as regras de formatação, que são do Prettier.
  prettier,
);
