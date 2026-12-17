import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#F5F3EE",
        paper: "#FBFAF7",
        ink: "#23221E",
        muted: "#7C776D",
        line: "#E7E3DA",
        accent: "#2F5B4F",
        "accent-dark": "#24483F",
        clay: "#C77B4A",
      },
      fontFamily: {
        sans: [
          '"Avenir Next"',
          '"Segoe UI"',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          "sans-serif",
        ],
        display: [
          '"Iowan Old Style"',
          '"Palatino Linotype"',
          "Palatino",
          "Georgia",
          '"Songti SC"',
          "serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(35, 34, 30, 0.035), 0 8px 24px -18px rgba(35, 34, 30, 0.16)",
        float: "0 18px 50px -18px rgba(35, 34, 30, 0.28)",
      },
    },
  },
  plugins: [],
};

export default config;
