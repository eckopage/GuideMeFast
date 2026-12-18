declare module '*.css' {
    const css: string;
    export default css;
}

/** Replaced with the package version at build time. */
declare const __VERSION__: string | undefined;
