/**
 * Icon library sourced from Lucide (ISC). Each icon is a named import so the
 * bundler tree-shakes unused glyphs. We stringify nodes ourselves rather than
 * use Lucide's `createElement` to avoid pulling its DOM runtime into the bundle.
 */

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowRight,
  Blend,
  Bold as BoldIcon,
  Check as CheckIcon,
  ChevronDown,
  ChevronLeft,
  Circle as CircleIcon,
  X as CloseIcon,
  Crop as CropIcon,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Frame as FrameIcon,
  Highlighter,
  Italic as ItalicIcon,
  Keyboard as KeyboardIcon,
  Link2,
  Link2Off,
  MousePointer2,
  Pencil,
  PenLine,
  Plus as PlusIcon,
  Redo2,
  RotateCcw,
  RotateCw,
  Scaling,
  Search as SearchIcon,
  SlidersHorizontal,
  Smile as SmileIcon,
  Square,
  Sticker as StickerIcon,
  Trash2,
  Type as TypeIcon,
  Undo2,
  Upload as UploadIcon,
} from 'lucide';

type IconNode = ReadonlyArray<readonly [string, Record<string, string | number>]>;

const DEFAULT_SVG_ATTRS: Record<string, string | number> = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 2,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true',
};

/** Stringify a Lucide icon node to inline SVG markup. */
export function iconHtml(node: IconNode, attrs: Record<string, string | number> = {}): string {
  const merged = { ...DEFAULT_SVG_ATTRS, ...attrs };
  const svgAttrs = Object.entries(merged)
    .map(([k, v]) => `${k}="${v}"`)
    .join(' ');
  const children = node
    .map(([tag, a]) => {
      const childAttrs = Object.entries(a)
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<${tag} ${childAttrs} />`;
    })
    .join('');
  return `<svg ${svgAttrs}>${children}</svg>`;
}

export type IconName =
  | 'select'
  | 'text'
  | 'rect'
  | 'ellipse'
  | 'arrow'
  | 'freehand'
  | 'highlight'
  | 'undo'
  | 'redo'
  | 'close'
  | 'delete'
  | 'check'
  | 'lockClosed'
  | 'lockOpen'
  | 'plus'
  | 'flipHorizontal'
  | 'flipVertical'
  | 'chevronDown'
  | 'keyboard'
  | 'bold'
  | 'italic'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'emoji'
  | 'search'
  | 'upload'
  | 'crop'
  | 'rotate'
  | 'rotateBack'
  | 'filter'
  | 'adjust'
  | 'annotate'
  | 'sticker'
  | 'redact'
  | 'resize'
  | 'frame'
  | 'back';

// Every `as IconNode` below narrows Lucide's node type: its attribute values
// are typed `string | number | undefined`, but Lucide's icon data never holds
// an undefined attribute, so `iconHtml` never writes `attr="undefined"`.
function resolve(name: IconName): IconNode {
  switch (name) {
    case 'select':
      return MousePointer2 as IconNode;
    case 'text':
      return TypeIcon as IconNode;
    case 'rect':
      return Square as IconNode;
    case 'ellipse':
      return CircleIcon as IconNode;
    case 'arrow':
      return ArrowRight as IconNode;
    case 'freehand':
      return Pencil as IconNode;
    case 'highlight':
      return Highlighter as IconNode;
    case 'undo':
      return Undo2 as IconNode;
    case 'redo':
      return Redo2 as IconNode;
    case 'close':
      return CloseIcon as IconNode;
    case 'delete':
      return Trash2 as IconNode;
    case 'check':
      return CheckIcon as IconNode;
    case 'lockClosed':
      return Link2 as IconNode;
    case 'lockOpen':
      return Link2Off as IconNode;
    case 'plus':
      return PlusIcon as IconNode;
    // Lucide names these after the mirror line, we name them after the direction.
    case 'flipHorizontal':
      return FlipVertical2 as IconNode;
    case 'flipVertical':
      return FlipHorizontal2 as IconNode;
    case 'chevronDown':
      return ChevronDown as IconNode;
    case 'keyboard':
      return KeyboardIcon as IconNode;
    case 'bold':
      return BoldIcon as IconNode;
    case 'italic':
      return ItalicIcon as IconNode;
    case 'alignLeft':
      return AlignLeft as IconNode;
    case 'alignCenter':
      return AlignCenter as IconNode;
    case 'alignRight':
      return AlignRight as IconNode;
    case 'emoji':
      return SmileIcon as IconNode;
    case 'search':
      return SearchIcon as IconNode;
    case 'upload':
      return UploadIcon as IconNode;
    case 'crop':
      return CropIcon as IconNode;
    case 'rotate':
      return RotateCw as IconNode;
    case 'rotateBack':
      return RotateCcw as IconNode;
    case 'filter':
      return Blend as IconNode;
    case 'adjust':
      return SlidersHorizontal as IconNode;
    case 'annotate':
      return PenLine as IconNode;
    case 'sticker':
      return StickerIcon as IconNode;
    case 'redact':
      return EyeOff as IconNode;
    case 'resize':
      return Scaling as IconNode;
    case 'frame':
      return FrameIcon as IconNode;
    case 'back':
      return ChevronLeft as IconNode;
  }
}

/** Render an icon by name. */
export function icon(name: IconName, attrs?: Record<string, string | number>): string {
  return iconHtml(resolve(name), attrs);
}
