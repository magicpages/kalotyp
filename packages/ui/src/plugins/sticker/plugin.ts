import {
  type AnnotateState,
  bakeAnnotate,
  initialAnnotateState,
  type UtilityPlugin,
} from '@magicpages/kalotyp-core';
import { prepareTextFonts } from '../annotate/fonts-loader.js';
import { createStickerLibrary } from './library.js';
import { mountStickerUtility } from './mount.js';

export interface StickerPluginOptions {
  /** Where the panel mounts (same panel-host-as-closure pattern as the other plugins). */
  readonly panelHost: HTMLElement;
  /**
   * Scope for the persisted "Yours" library; pass the same value as the
   * preferences scope (`getSiteScope(options.src)`).
   */
  readonly siteScope: string;
}

/**
 * Sticker tab. Stickers are annotate shapes, so the editor registers this
 * plugin against the annotate slot's store; `init` and `bake` are the
 * annotate ones, which lets a sticker commit bake through this slot directly.
 */
export function createStickerPlugin(options: StickerPluginOptions): UtilityPlugin<AnnotateState> {
  const library = createStickerLibrary(options.siteScope);
  return {
    id: 'sticker',
    init: (ctx) =>
      initialAnnotateState({ imageSize: { width: ctx.source.width, height: ctx.source.height } }),
    mount(stageHost, ctx, store) {
      const handle = mountStickerUtility({
        stageHost,
        utilHost: options.panelHost,
        source: ctx.source,
        store,
        library,
        viewport: ctx.viewport,
        onCommit: () => ctx.bus.emit('commit', { utility: 'sticker' }),
        onAnnounce: (message) => ctx.bus.emit('announce', { message }),
      });
      return { destroy: () => handle.destroy() };
    },
    async bake({ shapes }, source) {
      await prepareTextFonts(shapes);
      return bakeAnnotate({ shapes }, source);
    },
  };
}
