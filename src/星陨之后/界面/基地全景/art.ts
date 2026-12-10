declare const __BASE_ASSETS__: Record<string, string>;
const assetData = __BASE_ASSETS__;
/** Original illustrations, without a renderer, texture cache or GPU upload. */
export const art = (id: string, level: number) => assetData[`${id}:${level}`];
