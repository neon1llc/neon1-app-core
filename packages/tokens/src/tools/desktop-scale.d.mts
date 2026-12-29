export const SCALE: number;
export const STEP: number;
export const ROOT_SIZE: string;
export const DESKTOP: string;
export function scaleQuery(list: string): string;
export function scaleCss(css: string, options?: { root?: boolean; base?: number }): string;
export function desktopScale(options?: { base?: number }): any;
