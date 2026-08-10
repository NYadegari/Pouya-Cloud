/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: "#061018",
        panel: "#0c151c",
        line: "#1a2a36",
        mute: "#7f93a8",
        accent: {
          DEFAULT: "#3ecfbf",
          dim: "#2bb3a4",
          soft: "#134e4a",
        },
        warm: "#e8c39a",
      },
      fontFamily: {
        sans: ["var(--font-vazirmatn)", "Tahoma", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-vazirmatn)", "Tahoma", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 24px 60px rgba(0, 0, 0, 0.35)",
        glow: "0 0 48px rgba(62, 207, 191, 0.1)",
      },
    },
  },
  plugins: [],
};
