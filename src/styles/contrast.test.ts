import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src", "styles", "index.css"), "utf8");

function themeBlock(selector: RegExp) {
  const body = css.match(selector)?.[1];
  if (!body) throw new Error("Theme CSS block is missing");
  return body;
}

function token(block: string, name: string) {
  const value = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];
  if (!value) throw new Error(`Missing color token ${name}`);
  return value;
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(foreground: string, background: string) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe("theme text contrast", () => {
  it.each([
    [/:root\s*\{([^}]*)\}/, ["--bg", "--card-solid"], ["--fg", "--muted", "--brand-text", "--alert-text", "--mastered-text", "--shaky-text"], "--brand-button-bg", "--brand-button-fg", "--alert-button-bg", "--alert-button-fg"],
    [/:root\[data-theme="dark"\]\s*\{([^}]*)\}/, ["--bg", "--card-solid"], ["--fg", "--muted", "--brand-text", "--alert-text", "--mastered-text", "--shaky-text"], "--brand-button-bg", "--brand-button-fg", "--alert-button-bg", "--alert-button-fg"],
  ])("keeps body text and action buttons readable for a theme", (selector, surfaces, textTokens, brandBg, brandFg, alertBg, alertFg) => {
    const block = themeBlock(selector as RegExp);
    for (const surfaceName of surfaces as string[]) {
      const surface = token(block, surfaceName);
      for (const textName of textTokens as string[]) {
        expect(contrast(token(block, textName), surface), `${textName} on ${surfaceName}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(token(block, brandFg as string), token(block, brandBg as string))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token(block, alertFg as string), token(block, alertBg as string))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps white labels readable on the landing heatmap states", () => {
    for (const background of ["#15803d", "#b45309", "#c9171b", "#475569", "#1a6693"]) {
      expect(contrast("#ffffff", background), `white on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
