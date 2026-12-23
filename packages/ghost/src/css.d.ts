// Typecheck pulls in kalotyp-ui source, which side-effect-imports CSS.
declare module '*.css';

// Same for the sticker artwork kalotyp-ui inlines through Vite's `?raw` suffix.
declare module '*.svg?raw' {
  const markup: string;
  export default markup;
}
