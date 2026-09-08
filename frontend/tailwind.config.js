/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--ink) / <alpha-value>)",
        panel: "rgb(var(--panel) / <alpha-value>)",
        sidebar: "rgb(var(--sidebar) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        mute: "rgb(var(--mute) / <alpha-value>)",
        fg: "rgb(var(--fg) / <alpha-value>)",
        accent: {
          DEFAULT: "rgb(var(--accent) / <alpha-value>)",
          dim: "rgb(var(--accent-dim) / <alpha-value>)",
          soft: "#0c4a6e",
        },
        warm: {
          DEFAULT: "rgb(var(--warm) / <alpha-value>)",
          dim: "rgb(var(--warm-dim) / <alpha-value>)",
          soft: "#7c2d12",
        },
        success: {
          DEFAULT: "rgb(var(--success) / <alpha-value>)",
          dim: "#059669",
        },
        danger: {
          DEFAULT: "rgb(var(--danger) / <alpha-value>)",
          dim: "#dc2626",
        },
      },
      fontFamily: {
        sans: ["var(--font-vazirmatn)", "Tahoma", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-vazirmatn)", "Tahoma", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 12px 40px rgba(15, 23, 42, 0.08)",
        glow: "0 0 48px rgba(14, 165, 233, 0.1)",
        "glow-accent": "0 0 20px rgba(14, 165, 233, 0.18)",
        "glow-warm": "0 0 20px rgba(249, 115, 22, 0.18)",
      },
    },
  },
  plugins: [],
};
