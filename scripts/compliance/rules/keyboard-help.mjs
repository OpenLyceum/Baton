export const id = "keyboard-help";

const COMMENT = /\/\*[\s\S]*?\*\/|(?<![:"'`\\])\/\/.*/g;
const WIRED = /createKeyboardHelpNode\s*:\s*\(\)\s*=>\s*new\s+\w+KeyboardHelpContent\s*\(/;

/**
 * Keyboard help dialog (ACCESSIBILITY.md layer 2). One wiring shape fleet-wide: each Screen
 * subclass passes `createKeyboardHelpNode: () => new <Name>KeyboardHelpContent(…)` itself,
 * not a shared factory, main.ts or init.ts.
 */
export function check(ctx) {
  const files = ctx.files("src", ".ts");
  const unwired = files.filter((path) => {
    if (path.endsWith(".d.ts")) return false;
    const code = ctx.read(path).replace(COMMENT, "");
    if (/\bextends\s+Screen\s*</.test(code) && !WIRED.test(code)) return true;
    return ["src/main.ts", "src/init.ts"].includes(path) && code.includes("createKeyboardHelpNode");
  });
  return [
    files.some((path) => path.endsWith("KeyboardHelpContent.ts"))
      ? { level: "pass", detail: "*KeyboardHelpContent.ts present" }
      : {
          level: "fail",
          detail: "no *KeyboardHelpContent.ts under src/ (ACCESSIBILITY.md — Keyboard Shortcuts dialog)",
        },
    unwired.length
      ? {
          level: "fail",
          detail: `keyboard help not wired in the Screen as createKeyboardHelpNode: () => new <Name>KeyboardHelpContent(): ${unwired.join(" ")}`,
        }
      : { level: "pass", detail: "each Screen wires its *KeyboardHelpContent via createKeyboardHelpNode" },
  ];
}
