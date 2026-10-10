/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
/// <reference types="svelte" />

declare module '*.svelte' {
  import type { Component } from 'svelte';
  const component: Component<any, any, any>;
  export default component;
}
