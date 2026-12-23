// Side-effect CSS imports (see index.ts) need an ambient module declaration.
declare module '*.css';

// Sticker artwork is inlined as SVG markup through Vite's `?raw` suffix.
declare module '*.svg?raw' {
  const markup: string;
  export default markup;
}
