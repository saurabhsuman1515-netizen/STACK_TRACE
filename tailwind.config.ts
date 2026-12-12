import type { Config } from "tailwindcss";

export default {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#2c99d6", 50: "#eef7fc", 100: "#d6ecf8", 200: "#aed9f1", 400: "#58b0e0", 500: "#2c99d6", 600: "#1f7fb8", 700: "#1a6693" },
        alert: { DEFAULT: "#eb2f33", 600: "#c9171b" },
        navy: { DEFAULT: "#101827", 800: "#172438" },
        surface: "#f8fafc",
        muted: "#64748b",
        mastered: "#16a34a",
        shaky: "#f59e0b",
        gap: "#eb2f33",
      },
      fontFamily: {
        sans: ['"Inter"', "system-ui", "sans-serif"],
        display: ['"Space Grotesk"', '"Inter"', "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        glass: "0 8px 32px rgba(16, 24, 39, 0.08)",
        lift: "0 12px 40px rgba(44, 153, 214, 0.18)",
      },
      borderRadius: { xl2: "1.25rem" },
      keyframes: {
        pulseRing: { "0%": { boxShadow: "0 0 0 0 rgba(235,47,51,0.45)" }, "100%": { boxShadow: "0 0 0 14px rgba(235,47,51,0)" } },
      },
      animation: { pulseRing: "pulseRing 1.8s ease-out infinite" },
    },
  },
  plugins: [],
} satisfies Config;
