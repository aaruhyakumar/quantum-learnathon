declare module 'node:fs' {
  const fs: {
    readFileSync(path: string): Uint8Array;
    existsSync(path: string): boolean;
  };
  export default fs;
  export const readFileSync: (path: string) => Uint8Array;
  export const existsSync: (path: string) => boolean;
}

declare module 'node:path' {
  const path: {
    dirname(p: string): string;
    resolve(...paths: string[]): string;
  };
  export default path;
  export const dirname: (p: string) => string;
  export const resolve: (...paths: string[]) => string;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}
