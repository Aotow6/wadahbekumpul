/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "brand-maroon": "#3E1A2B", // Warna ungu gelap sidebar & tombol
        "brand-cream": "#FDF8E8", // Warna background utama
        "brand-orange": "#EE5836", // Warna tombol utama
        "brand-border": "#3E1A2B", // Border tebal khas figma
      },
      fontFamily: {
        sans: ['DM Sans', 'sans-serif'],
        display: ['Bricolage Grotesque', 'sans-serif'],
        mono: ['DM Mono', 'monospace'],  
      },
    },
  },
  plugins: [],
};
