/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: "#0e1628",
        panel: "#1e293b",
        sidebar: "#16213b",
        line: "#334155",
        mute: "#94a3b8",
        accent: {
          DEFAULT: "#0ea5e9",
          dim: "#0284c7",
          soft: "#0c4a6e",
        },
        warm: {
          DEFAULT: "#f97316",
          dim: "#ea580c",
          soft: "#7c2d12",
        },
        success: {
          DEFAULT: "#10b981",
          dim: "#059669",
        },
        danger: {
          DEFAULT: "#ef4444",
          dim: "#dc2626",
        },
      },
      fontFamily: {
        sans: ["var(--font-vazirmatn)", "Tahoma", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-vazirmatn)", "Tahoma", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 24px 60px rgba(0, 0, 0, 0.45)",
        glow: "0 0 48px rgba(14, 165, 233, 0.12)",
        "glow-accent": "0 0 20px rgba(14, 165, 233, 0.25)",
        "glow-warm": "0 0 20px rgba(249, 115, 22, 0.28)",
      },
    },
  },
  plugins: [],
};
