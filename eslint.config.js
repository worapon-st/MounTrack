import hooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const rawColour = {
  selector: "Literal[value=/#(?:[0-9a-f]{3}){1,2}\\b|\\b(?:rgb|hsl|oklch)a?\\(/i]",
  message: "Use a colour token from DESIGN.md section 4.",
};
const agentLook = {
  selector: "Literal[value=/(?:^|\\s|:)(?:text|bg|border|fill|stroke)-agent|border-dashed/]",
  message: "Agent blue and dashed borders mean 'suggestion'. Use a component from components/agent.",
};
const syntax = (...rules) => ({ "no-restricted-syntax": ["error", ...rules] });

export default tseslint.config(
  { ignores: ["dist", "dist-fake", "src-tauri", "node_modules", "playwright-report", "test-results", ".dev-data"] },
  ...tseslint.configs.strict,
  hooks.configs.flat["recommended-latest"],
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      ...syntax(rawColour, agentLook),
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@tauri-apps/*"], message: "UI code goes through src/api." }] },
      ],
    },
  },
  { files: ["src/api/**"], rules: { "no-restricted-imports": "off" } },
  { files: ["src/components/agent/**"], rules: syntax(rawColour) },
);
