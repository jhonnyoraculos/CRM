/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          red: "#b0102a",
          redDark: "#8f0d24",
          navy: "#1f2f6b",
          navyLight: "#2f4a9b",
          sand: "#f3ede6",
          cloud: "#f5f6fa",
        },
      },
    },
  },
  plugins: [],
};
