/* eslint-disable jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-element-interactions */
import { collectBrowserMetadata } from '@extension/shared/lib/utils/browser-metadata.js';
import { useEffect, useState, useCallback, useRef } from 'react';
import type {
  Region,
  ShowScreenshotMessage,
  ActivateToolMessage,
  CaptureCompleteMessage,
  OverlayTheme,
} from '@extension/shared';

type OverlayState = 'idle' | 'selecting';

interface Stroke {
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
}

interface Comment {
  x: number;
  y: number;
  text: string;
  color: string;
  order: number;
}

interface Selection extends Region {
  color: string;
}

interface PlacedImage {
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  order: number;
}

type CanvasSubTool = 'draw' | 'text' | 'image';

const isLightColor = (color: string) => color === '#FFFFFF' || color === '#F59E0B' || color === '#FAF8F7';

// Custom SVG cursors — dark icons with white outer stroke for visibility on any background
const makeCursor = (svg: string, x = 12, y = 12) => {
  const enhanced = svg
    .replace(/fill="white"/g, 'fill="#1a1a1a"')
    .replace('fill="none">', 'fill="none"><g stroke="white" stroke-width="2" paint-order="stroke fill">')
    .replace('</svg>', '</g></svg>');
  return `url("data:image/svg+xml,${encodeURIComponent(enhanced)}") ${x} ${y}, crosshair`;
};

const CURSOR_SELECT = makeCursor(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4.97896 2.74473C3.59074 2.25247 2.25247 3.59074 2.74473 4.97896L8.35702 20.8063C8.89212 22.3153 11.005 22.3729 11.6215 20.8952L14.3118 14.4463C14.3371 14.3855 14.3855 14.3371 14.4463 14.3118L20.8952 11.6215C22.3729 11.005 22.3153 8.89213 20.8063 8.35702L4.97896 2.74473Z" fill="white"/></svg>`,
  4,
  4,
);

const CURSOR_DRAW = makeCursor(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M19.4324 2.73845C19.9368 3.27778 20.1599 4.06457 19.8747 4.87143C19.2694 6.58361 18.0774 7.9952 17.0782 8.95837C16.6963 9.32647 16.3352 9.63608 16.0333 9.87922L16.1696 9.97937C17.1001 10.663 17.586 11.9544 16.9272 13.0971C15.7056 15.2164 12.5711 18.9 5.73462 18.9C5.68309 18.9 5.63277 18.8948 5.58416 18.8849C5.52739 19.6671 5.5 20.4573 5.5 21.25C5.5 21.6642 5.16421 22 4.75 22C4.33579 22 4 21.6642 4 21.25C4 16.8193 4.82101 12.3197 6.90854 8.76516C9.01508 5.17831 12.3988 2.58337 17.401 2.01628C18.1892 1.92692 18.9389 2.21078 19.4324 2.73845Z" fill="white"/></svg>`,
  4,
  20,
);

const CURSOR_COMMENT = makeCursor(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path fill-rule="evenodd" clip-rule="evenodd" d="M21.002 5.75C21.002 4.23122 19.7707 3 18.252 3H5.75195C4.23317 3 3.00195 4.23122 3.00195 5.75V21.75C3.00195 22.0226 3.14991 22.2738 3.38838 22.406C3.62684 22.5382 3.91825 22.5305 4.14945 22.386L7.90625 20.038C7.94598 20.0132 7.99189 20 8.03875 20H18.252C19.7707 20 21.002 18.7688 21.002 17.25V5.75ZM6.49976 11.5C6.49976 12.0523 6.94747 12.5 7.49976 12.5C8.05204 12.5 8.49976 12.0523 8.49976 11.5C8.49976 10.9477 8.05204 10.5 7.49976 10.5C6.94747 10.5 6.49976 10.9477 6.49976 11.5ZM10.9998 11.5C10.9998 12.0523 11.4475 12.5 11.9998 12.5C12.552 12.5 12.9998 12.0523 12.9998 11.5C12.9998 10.9477 12.552 10.5 11.9998 10.5C11.4475 10.5 10.9998 10.9477 10.9998 11.5ZM16.4998 12.5C15.9475 12.5 15.4998 12.0523 15.4998 11.5C15.4998 10.9477 15.9475 10.5 16.4998 10.5C17.052 10.5 17.4998 10.9477 17.4998 11.5C17.4998 12.0523 17.052 12.5 16.4998 12.5Z" fill="white"/></svg>`,
  4,
  20,
);

const CURSOR_IMAGE = makeCursor(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12.875 8.75C12.875 7.43832 13.9383 6.375 15.25 6.375C16.5617 6.375 17.625 7.43832 17.625 8.75C17.625 10.0617 16.5617 11.125 15.25 11.125C13.9383 11.125 12.875 10.0617 12.875 8.75Z" fill="white"/><path fill-rule="evenodd" clip-rule="evenodd" d="M5.75 3C4.23122 3 3 4.23122 3 5.75V18.25C3 19.7688 4.23122 21.0002 5.75 21.0002H18.25C19.6976 21.0002 20.884 19.8816 20.992 18.4616C20.9973 18.3918 21 18.3213 21 18.2502V5.75C21 4.23122 19.7688 3 18.25 3H5.75ZM19.5 12.7012V5.75C19.5 5.05964 18.9404 4.5 18.25 4.5H5.75C5.05964 4.5 4.5 5.05964 4.5 5.75V12.8997L6.3956 11.4815C6.40647 11.4734 6.41756 11.4656 6.42886 11.458C7.55152 10.7096 9.05135 10.8862 9.96947 11.8749C11.4437 13.4625 12.9814 14.7037 15 14.7037C16.9278 14.7037 18.1858 14.0134 19.4661 12.7342C19.4772 12.7228 19.4885 12.7118 19.5 12.7012Z" fill="white"/></svg>`,
);

const CURSOR_ERASER = makeCursor(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M20.25 14.25L14.25 20.25H10L4.75 15L13 6.75C13.5523 6.19772 14.4477 6.19772 15 6.75L20.25 12C20.8023 12.5523 20.8023 13.4477 20.25 14.25Z" fill="white"/><path d="M14.5 20.25H20.25" stroke="white" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  4,
  20,
);

const STROKE_COLORS_BASE = [
  '#EF4444', // red
  '#F59E0B', // amber
  '#22C55E', // green
  '#3B82F6', // blue
  '#EC4899', // pink
];

const STROKE_WIDTHS = [
  { value: 2, label: 'S' },
  { value: 4, label: 'M' },
  { value: 8, label: 'L' },
];

/** Aligned with side panel `tokens.css` / `--nope-*` (dark default) */
const DEFAULT_OVERLAY_THEME: OverlayTheme = {
  accent: '#5b6cf7',
  accentLight: 'rgba(91, 108, 247, 0.12)',
  surface: '#0a0a0a',
  textPrimary: '#ededed',
  textSecondary: '#888888',
  border: '#2c2c2c',
  drawDefault: '#000000',
  textTertiary: '#666666',
  interactionHover: 'rgba(255, 255, 255, 0.08)',
};
const UI_FONT_STACK = `var(--nope-font-sans, "Geist Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif)`;
const getStrokeColors = () => STROKE_COLORS_BASE;

// "x" bubble shown in the top-right corner of selections / comments when the
// user hovers them. Background is the current theme's accent so it reads as
// an interactive control, not a decorative dot.
const getDeleteBubbleStyle = (accent: string): React.CSSProperties => ({
  position: 'absolute',
  top: -10,
  right: -10,
  width: 22,
  height: 22,
  borderRadius: '50%',
  border: '1px solid rgba(0, 0, 0, 0.25)',
  background: accent,
  color: '#fff',
  fontSize: 16,
  lineHeight: 1,
  fontWeight: 600,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.4)',
  zIndex: 99999,
  fontFamily: UI_FONT_STACK,
  pointerEvents: 'auto',
  userSelect: 'none',
});

/**
 * Distance from a point P to the line segment AB. Used by the eraser's
 * hit-test: a stroke is erased if any of its segments comes within
 * (stroke.width / 2 + ERASER_SLOP) pixels of the click point.
 */
const distancePointToSegment = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) {
    const dx = px - ax;
    const dy = py - ay;
    return Math.sqrt(dx * dx + dy * dy);
  }
  let t = ((px - ax) * abx + (py - ay) * aby) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  return Math.sqrt(dx * dx + dy * dy);
};

/** Eraser slop — extra pixels beyond stroke half-width that still count as a hit. */
const ERASER_SLOP = 4;

/** Returns the index of the topmost stroke under (px, py), or -1 if none. */
const findStrokeAt = (strokesArr: Stroke[], px: number, py: number): number => {
  for (let i = strokesArr.length - 1; i >= 0; i--) {
    const s = strokesArr[i];
    const radius = s.width / 2 + ERASER_SLOP;
    for (let j = 0; j < s.points.length; j++) {
      const a = s.points[j];
      const b = s.points[Math.min(j + 1, s.points.length - 1)];
      if (distancePointToSegment(px, py, a.x, a.y, b.x, b.y) <= radius) return i;
    }
  }
  return -1;
};

/**
 * Snap a point to the nearest axis-aligned or 45-degree diagonal line
 * relative to an origin. Used for Shift-constrained straight lines.
 */
const snapToAxis = (origin: { x: number; y: number }, point: { x: number; y: number }) => {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const angle = Math.atan2(dy, dx);
  // Round to nearest 45-degree increment (pi/4)
  const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  const distance = Math.sqrt(dx * dx + dy * dy);
  return {
    x: origin.x + Math.cos(snappedAngle) * distance,
    y: origin.y + Math.sin(snappedAngle) * distance,
  };
};

const renderPencilStrokes = (
  ctx: CanvasRenderingContext2D,
  strokesToDraw: Stroke[],
  scaleX: number,
  scaleY: number,
) => {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokesToDraw) {
    const pts = stroke.points;
    if (pts.length < 2) continue;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width * Math.max(scaleX, scaleY);
    ctx.beginPath();
    ctx.moveTo(pts[0].x * scaleX, pts[0].y * scaleY);
    if (pts.length === 2) {
      // Single segment — straight line
      ctx.lineTo(pts[1].x * scaleX, pts[1].y * scaleY);
    } else {
      // Quadratic Bézier through midpoints: raw input points act as control points,
      // midpoints between consecutive inputs become the actual curve endpoints.
      // This naturally smooths the path without distorting the overall shape.
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = ((pts[i].x + pts[i + 1].x) / 2) * scaleX;
        const midY = ((pts[i].y + pts[i + 1].y) / 2) * scaleY;
        ctx.quadraticCurveTo(pts[i].x * scaleX, pts[i].y * scaleY, midX, midY);
      }
      // Final segment to the last point
      ctx.lineTo(pts[pts.length - 1].x * scaleX, pts[pts.length - 1].y * scaleY);
    }
    ctx.stroke();
  }
};

const renderComments = (ctx: CanvasRenderingContext2D, commentsToDraw: Comment[], scaleX: number, scaleY: number) => {
  const scale = Math.max(scaleX, scaleY);
  const fontSize = 14 * scale;
  const lineHeight = fontSize * 1.3;
  ctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textBaseline = 'top';

  for (const comment of commentsToDraw) {
    if (!comment.text) continue;
    const textColor = isLightColor(comment.color) ? '#000000' : '#FFFFFF';
    const padding = 8 * scale;
    const borderRadius = 6 * scale;
    const lines = comment.text.split('\n');
    const maxLineWidth = Math.max(...lines.map(l => ctx.measureText(l).width));
    const boxW = maxLineWidth + padding * 2;
    const boxH = lines.length * lineHeight + padding * 2;
    const cx = comment.x * scaleX;
    const cy = comment.y * scaleY;

    ctx.beginPath();
    ctx.roundRect(cx, cy, boxW, boxH, borderRadius);
    ctx.fillStyle = comment.color;
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1 * scale;
    ctx.setLineDash([]);
    ctx.stroke();

    ctx.fillStyle = textColor;
    lines.forEach((line, i) => {
      ctx.fillText(line, cx + padding, cy + padding + i * lineHeight);
    });
  }
};

const renderPlacedImages = (
  ctx: CanvasRenderingContext2D,
  images: PlacedImage[],
  scaleX: number,
  scaleY: number,
): Promise<void> =>
  Promise.all(
    images.map(
      pi =>
        new Promise<void>(resolve => {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, pi.x * scaleX, pi.y * scaleY, pi.width * scaleX, pi.height * scaleY);
            // Border
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 1 * Math.max(scaleX, scaleY);
            ctx.setLineDash([]);
            ctx.strokeRect(pi.x * scaleX, pi.y * scaleY, pi.width * scaleX, pi.height * scaleY);
            resolve();
          };
          img.onerror = () => resolve();
          img.src = pi.dataUrl;
        }),
    ),
  ).then(() => {});

const App = () => {
  const [state, setState] = useState<OverlayState>('idle');
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<'select' | 'pencil' | 'inspect' | 'cursor' | 'eraser'>('select');
  const [recordingMode, setRecordingMode] = useState(false);
  const recordingModeRef = useRef(false);
  const [recordingPointerMode, setRecordingPointerMode] = useState(false);
  // Scroll position in recording mode. Click coords for comments / selections /
  // images are stored document-relative (so they stay pinned to page elements
  // during the recording), but they render inside a viewport-fixed container
  // — so we subtract this on render. The redraw effect below keeps it in sync.
  const [recordingScroll, setRecordingScroll] = useState({ x: 0, y: 0 });
  const imgRef = useRef<HTMLImageElement>(null);
  const isDragging = useRef(false);
  const justFinishedDrag = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragCurrentRef = useRef<{ x: number; y: number } | null>(null);
  const [, forceRender] = useState(0);

  // Toast state for copy-to-clipboard feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Shift-hint tooltip state — auto-dismisses after first show
  const [shiftHintVisible, setShiftHintVisible] = useState(false);
  const shiftHintShownRef = useRef(false);
  const shiftHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pencil tool state
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [currentStroke, setCurrentStroke] = useState<Stroke | null>(null);
  const pencilCanvasRef = useRef<HTMLCanvasElement>(null);
  const isPencilDrawing = useRef(false);
  const strokeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [strokeColor, setStrokeColor] = useState('#EF4444');
  const strokeColorRef = useRef('#EF4444');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [canvasSubTool, setCanvasSubTool] = useState<CanvasSubTool>('draw');
  const [overlayTheme, setOverlayTheme] = useState<OverlayTheme>(DEFAULT_OVERLAY_THEME);
  const [pageBlurring, setPageBlurring] = useState(false);
  const pageBlurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load theme from storage on mount so recording mode (and initial load) uses correct theme
  useEffect(() => {
    const NAMED_THEMES: Record<string, OverlayTheme> = {
      'ask-phill': {
        accent: '#D8CCB5',
        accentLight: 'rgba(216,204,181,0.2)',
        surface: '#1C1C1C',
        textPrimary: '#FAF8F7',
        textSecondary: 'rgba(250,248,247,0.5)',
        border: 'rgba(255,255,255,0.1)',
        drawDefault: '#FAF8F7',
        textTertiary: 'rgba(250,248,247,0.35)',
        interactionHover: 'rgba(255,255,255,0.08)',
      },
      strix: {
        accent: '#FFDB32',
        accentLight: 'rgba(255,219,50,0.15)',
        surface: '#222222',
        textPrimary: '#FFFFFF',
        textSecondary: 'rgba(255,255,255,0.55)',
        border: 'rgba(255,255,255,0.1)',
        drawDefault: '#FFFFFF',
        textTertiary: 'rgba(255,255,255,0.38)',
        interactionHover: 'rgba(255,255,255,0.08)',
      },
    };
    chrome.storage.local.get(['extensionTheme', 'theme']).then(result => {
      const themeId = result.extensionTheme as string | undefined;
      const baseTheme = result.theme as string | undefined;
      if (themeId && themeId !== 'default' && NAMED_THEMES[themeId]) {
        setOverlayTheme(NAMED_THEMES[themeId]);
      } else if (baseTheme === 'light') {
        setOverlayTheme({
          accent: '#5b6cf7',
          accentLight: 'rgba(0,0,0,0.08)',
          surface: '#fafafa',
          textPrimary: '#171717',
          textSecondary: '#525252',
          border: '#e5e5e5',
          drawDefault: '#000000',
          textTertiary: '#a3a3a3',
          interactionHover: 'rgba(0,0,0,0.06)',
        });
      }
      // Dark default already set as initial state
    });
  }, []);
  const [comments, setComments] = useState<Comment[]>([]);
  const [editingComment, setEditingComment] = useState<{ x: number; y: number } | null>(null);
  const editingCommentRef = useRef<{ x: number; y: number } | null>(null);
  const commentInputRef = useRef<HTMLDivElement>(null);
  const [draggingCommentIndex, setDraggingCommentIndex] = useState<number | null>(null);
  const dragCommentOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  // Placed images state
  const [placedImages, setPlacedImages] = useState<PlacedImage[]>([]);
  const [draggingImageIndex, setDraggingImageIndex] = useState<number | null>(null);
  const dragImageOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [resizingImageIndex, setResizingImageIndex] = useState<number | null>(null);
  const resizeStart = useRef<{ mouseX: number; mouseY: number; w: number; h: number }>({
    mouseX: 0,
    mouseY: 0,
    w: 0,
    h: 0,
  });

  // Accumulated annotations from select/inspect tools
  const [selections, setSelections] = useState<Selection[]>([]);
  const [htmlSnippets, setHtmlSnippets] = useState<string[]>([]);
  // Hover state for the delete-on-hover X buttons. Per-array indexes; null when nothing hovered.
  const [hoveredSelectionIndex, setHoveredSelectionIndex] = useState<number | null>(null);
  const [hoveredCommentIndex, setHoveredCommentIndex] = useState<number | null>(null);
  // Selection drag state — mirrors the comment / image patterns. Offset is the
  // mouse-in-viewport minus the selection's rendered top-left at grab time.
  const [draggingSelectionIndex, setDraggingSelectionIndex] = useState<number | null>(null);
  const dragSelectionOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  // Inspect tool state
  const [inspectActive, setInspectActive] = useState(false);
  const [inspectHighlight, setInspectHighlight] = useState<DOMRect | null>(null);
  const [inspectElInfo, setInspectElInfo] = useState('');
  const [capturedElements, setCapturedElements] = useState<string[]>([]);
  const inspectHoveredEl = useRef<Element | null>(null);

  const backdropRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<OverlayState>('idle');
  const screenshotUrlRef = useRef<string | null>(null);
  const handleDoneRef = useRef<((shouldDismiss?: boolean) => void) | null>(null);
  const orderCounter = useRef(0);
  const closedDialogs = useRef<HTMLDialogElement[]>([]);

  // Close all open <dialog> elements on the host page so they don't render
  // above our overlay (the browser top layer beats any z-index).
  const closeHostDialogs = useCallback(() => {
    const openDialogs = document.querySelectorAll('dialog[open]');
    closedDialogs.current = [];
    openDialogs.forEach(d => {
      const dialog = d as HTMLDialogElement;
      closedDialogs.current.push(dialog);
      dialog.close();
    });
  }, []);

  // Re-open dialogs that we closed when overlay activated
  const restoreHostDialogs = useCallback(() => {
    closedDialogs.current.forEach(dialog => {
      if (dialog.isConnected) {
        dialog.showModal();
      }
    });
    closedDialogs.current = [];
  }, []);

  const dismiss = useCallback(() => {
    setState('idle');
    setScreenshotUrl(null);
    isDragging.current = false;
    dragStartRef.current = null;
    dragCurrentRef.current = null;
    setStrokes([]);
    setCurrentStroke(null);
    isPencilDrawing.current = false;
    strokeOriginRef.current = null;
    setComments([]);
    setEditingComment(null);
    setCanvasSubTool('draw');
    setDraggingCommentIndex(null);
    setDraggingSelectionIndex(null);
    setInspectActive(false);
    setInspectHighlight(null);
    inspectHoveredEl.current = null;
    setSelections([]);
    setHtmlSnippets([]);
    setCapturedElements([]);
    setPlacedImages([]);
    setDraggingImageIndex(null);
    setResizingImageIndex(null);
    actionHistory.current = [];
    orderCounter.current = 0;

    // Re-open any dialogs we closed when the overlay activated
    restoreHostDialogs();

    // Notify side panel that overlay is closed so buttons reset
    chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: '' } });
  }, [restoreHostDialogs]);

  useEffect(() => {
    const listener = (
      message: ShowScreenshotMessage | ActivateToolMessage | { type: string; payload?: OverlayTheme },
    ) => {
      if (message.type === 'UPDATE_OVERLAY_THEME') {
        setOverlayTheme(message.payload ? (message.payload as OverlayTheme) : DEFAULT_OVERLAY_THEME);
        return;
      }
      if (message.type === 'THEME_TRANSITION') {
        const phase = (message as { type: string; payload?: { phase: string } }).payload?.phase;
        if (pageBlurTimerRef.current) clearTimeout(pageBlurTimerRef.current);
        if (phase === 'out') {
          setPageBlurring(true);
        } else {
          // Delay unmount until fade-out transition completes
          pageBlurTimerRef.current = setTimeout(() => setPageBlurring(false), 220);
        }
        return;
      }
      if (message.type === 'SHOW_SCREENSHOT') {
        const tool = message.payload.tool ?? 'select';
        if (message.payload.theme) setOverlayTheme(message.payload.theme);

        // Close any open <dialog> elements so they don't render above our overlay
        closeHostDialogs();

        // If overlay is already active with content, just switch the tool
        if (stateRef.current === 'selecting' && screenshotUrlRef.current) {
          setActiveTool(tool);
          // Re-send metadata in case side panel needs it
          collectBrowserMetadata().then(metadata => {
            chrome.runtime.sendMessage({ type: 'BROWSER_METADATA', payload: metadata });
          });
          return;
        }

        setActiveTool(tool);

        if (tool === 'inspect') {
          // Inspect mode: no screenshot overlay, work on live page
          setInspectActive(true);
          setInspectHighlight(null);
          inspectHoveredEl.current = null;
          setScreenshotUrl(message.payload.screenshotDataUrl);
          // Send browser metadata for inspect mode too
          collectBrowserMetadata().then(metadata => {
            chrome.runtime.sendMessage({ type: 'BROWSER_METADATA', payload: metadata });
          });
          return;
        }

        setScreenshotUrl(message.payload.screenshotDataUrl);
        setInspectActive(false);
        isDragging.current = false;
        dragStartRef.current = null;
        dragCurrentRef.current = null;
        setStrokes([]);
        setCurrentStroke(null);
        isPencilDrawing.current = false;
        setComments([]);
        setEditingComment(null);
        setCanvasSubTool('draw');
        setSelections([]);
        setHtmlSnippets([]);
        actionHistory.current = [];
        setState('selecting');

        // Send browser metadata to side panel immediately
        collectBrowserMetadata().then(metadata => {
          chrome.runtime.sendMessage({ type: 'BROWSER_METADATA', payload: metadata });
        });
      }
      if (message.type === 'ACTIVATE_TOOL') {
        setActiveTool(message.payload.tool);
      }
      if (message.type === 'REQUEST_CAPTURE') {
        // Trigger capture and send CAPTURE_COMPLETE without dismissing overlay
        handleDoneRef.current?.(false);
      }
      if (message.type === 'DISMISS_OVERLAY') {
        dismiss();
      }
      if (message.type === 'ACTIVATE_RECORDING_OVERLAY') {
        // Idempotent: the side panel broadcasts to every tab in the window
        // and re-broadcasts on tab activation, so this message can arrive
        // multiple times during a single recording. Skip the state reset
        // when we're already in recording mode — otherwise switching back
        // to a tab where the user had drawn strokes would wipe them.
        if (recordingModeRef.current) return;
        // Recording mode: transparent overlay with pencil toolbar, no screenshot
        setRecordingMode(true);
        recordingModeRef.current = true;
        setRecordingPointerMode(true); // Start in pointer mode so user can interact
        setActiveTool('pencil');
        setScreenshotUrl('recording'); // placeholder to make overlayActive truthy
        setStrokes([]);
        setCurrentStroke(null);
        isPencilDrawing.current = false;
        setComments([]);
        setEditingComment(null);
        setCanvasSubTool('draw');
        setSelections([]);
        actionHistory.current = [];
        setState('selecting');
      }
      if (message.type === 'STOP_RECORDING_OVERLAY') {
        // Clean up overlay silently — don't call dismiss() which sends TOOL_SWITCHED
        // and would cause the side panel to navigate away from create-issue view
        setRecordingMode(false);
        recordingModeRef.current = false;
        setState('idle');
        setScreenshotUrl(null);
        setStrokes([]);
        setCurrentStroke(null);
        setSelections([]);
        setComments([]);
        setEditingComment(null);
        isPencilDrawing.current = false;
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  // Render pencil strokes onto the overlay canvas
  const redrawPencilCanvas = useCallback((allStrokes: Stroke[], active: Stroke | null) => {
    const canvas = pencilCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Retina-aware: set canvas backing pixels to devicePixelRatio
    const dpr = window.devicePixelRatio || 1;
    const rect = img.getBoundingClientRect();
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Scale strokes by dpr so they map from CSS coords to backing pixels
    const combined = active ? [...allStrokes, active] : allStrokes;

    // In recording mode, offset strokes by scroll position so they stay at document position
    if (recordingModeRef.current) {
      const scrollX = window.scrollX;
      const scrollY = window.scrollY;
      const scrollAdjusted = combined.map(s => ({
        ...s,
        points: s.points.map(p => ({ x: p.x - scrollX, y: p.y - scrollY })),
      }));
      renderPencilStrokes(ctx, scrollAdjusted, dpr, dpr);
    } else {
      renderPencilStrokes(ctx, combined, dpr, dpr);
    }
  }, []);

  // Redraw when strokes change (e.g. after undo)
  useEffect(() => {
    if (state === 'selecting') {
      redrawPencilCanvas(strokes, currentStroke);
    }
  }, [strokes, currentStroke, activeTool, state, redrawPencilCanvas]);

  // In recording mode, redraw on scroll so strokes stay at document position,
  // and update recordingScroll so DOM-positioned overlay elements (comments,
  // selections, images) follow the page as it scrolls.
  useEffect(() => {
    if (!recordingMode || state !== 'selecting') return;
    setRecordingScroll({ x: window.scrollX, y: window.scrollY });
    const onScroll = () => {
      setRecordingScroll({ x: window.scrollX, y: window.scrollY });
      redrawPencilCanvas(strokes, currentStroke);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [recordingMode, state, strokes, currentStroke, redrawPencilCanvas]);

  const hasAnyContent = strokes.length > 0 || comments.length > 0 || selections.length > 0 || placedImages.length > 0;

  // Show a brief toast message
  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2000);
  }, []);

  // Show shift-hint when draw sub-tool activates (once per overlay session)
  useEffect(() => {
    if (activeTool === 'pencil' && canvasSubTool === 'draw' && state === 'selecting' && !shiftHintShownRef.current) {
      shiftHintShownRef.current = true;
      setShiftHintVisible(true);
      shiftHintTimerRef.current = setTimeout(() => setShiftHintVisible(false), 4000);
    }
    return () => {
      if (shiftHintTimerRef.current) clearTimeout(shiftHintTimerRef.current);
    };
  }, [activeTool, canvasSubTool, state]);

  // Reset shift-hint flag when overlay is dismissed
  useEffect(() => {
    if (state === 'idle') {
      shiftHintShownRef.current = false;
      setShiftHintVisible(false);
    }
  }, [state]);

  // Lock body scroll when screenshot overlay is active (not recording — recording needs scroll)
  useEffect(() => {
    if (state === 'selecting' && !recordingMode) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [state, recordingMode]);

  // Copy annotated canvas to clipboard
  const copyCanvasToClipboard = useCallback(() => {
    if (!screenshotUrl) return;
    const srcImg = new Image();
    srcImg.onload = async () => {
      const offscreen = document.createElement('canvas');
      offscreen.width = srcImg.naturalWidth;
      offscreen.height = srcImg.naturalHeight;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(srcImg, 0, 0);

      const displayedImg = imgRef.current;
      const displayRect = displayedImg?.getBoundingClientRect();
      const scaleX = displayRect ? srcImg.naturalWidth / displayRect.width : window.devicePixelRatio;
      const scaleY = displayRect ? srcImg.naturalHeight / displayRect.height : window.devicePixelRatio;

      // Draw selections
      for (const region of selections) {
        const rx = region.x * srcImg.naturalWidth;
        const ry = region.y * srcImg.naturalHeight;
        const rw = region.width * srcImg.naturalWidth;
        const rh = region.height * srcImg.naturalHeight;
        ctx.strokeStyle = region.color;
        ctx.lineWidth = 3 * Math.max(scaleX, scaleY);
        ctx.setLineDash([8 * scaleX, 4 * scaleX]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.fillStyle = `${region.color}20`;
        ctx.fillRect(rx, ry, rw, rh);
      }
      ctx.setLineDash([]);

      // Draw placed images, then strokes and comments
      await renderPlacedImages(ctx, placedImages, scaleX, scaleY);
      renderPencilStrokes(ctx, strokes, scaleX, scaleY);
      renderComments(ctx, comments, scaleX, scaleY);

      offscreen.toBlob(async blob => {
        if (!blob) return;
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast('Copied to clipboard!');
        } catch {
          showToast('Copy failed');
        }
      }, 'image/png');
    };
    srcImg.src = screenshotUrl;
  }, [screenshotUrl, strokes, comments, selections, placedImages, showToast]);

  const handleDone = useCallback(
    (shouldDismiss = true) => {
      if (!screenshotUrl) return;

      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);

        const displayedImg = imgRef.current;
        const displayRect = displayedImg?.getBoundingClientRect();
        const scaleX = displayRect ? img.naturalWidth / displayRect.width : window.devicePixelRatio;
        const scaleY = displayRect ? img.naturalHeight / displayRect.height : window.devicePixelRatio;

        // Draw selection rectangles (stored as fractions 0-1, scale to full image)
        for (const region of selections) {
          const rx = region.x * img.naturalWidth;
          const ry = region.y * img.naturalHeight;
          const rw = region.width * img.naturalWidth;
          const rh = region.height * img.naturalHeight;
          ctx.strokeStyle = region.color;
          ctx.lineWidth = 3 * Math.max(scaleX, scaleY);
          ctx.setLineDash([8 * scaleX, 4 * scaleX]);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.fillStyle = `${region.color}20`;
          ctx.fillRect(rx, ry, rw, rh);
        }
        ctx.setLineDash([]);

        // Draw placed images, then strokes and comments on top
        renderPlacedImages(ctx, placedImages, scaleX, scaleY).then(async () => {
          renderPencilStrokes(ctx, strokes, scaleX, scaleY);
          renderComments(ctx, comments, scaleX, scaleY);

          const annotatedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
          const browserMetadata = await collectBrowserMetadata();
          const captureMessage: CaptureCompleteMessage = {
            type: 'CAPTURE_COMPLETE',
            payload: {
              screenshotDataUrl: screenshotUrl,
              annotatedScreenshotDataUrl: annotatedDataUrl,
              region: selections[0]
                ? {
                    x: selections[0].x * window.innerWidth,
                    y: selections[0].y * window.innerHeight,
                    width: selections[0].width * window.innerWidth,
                    height: selections[0].height * window.innerHeight,
                  }
                : undefined,
              pageUrl: window.location.href,
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
              htmlSnippet:
                htmlSnippets.length > 0
                  ? htmlSnippets
                      .map((snippet, i) => {
                        const elInfo = capturedElements[i];
                        return elInfo ? `<!-- ${elInfo} -->\n${snippet}` : snippet;
                      })
                      .join('\n\n---\n\n')
                  : undefined,
              browserMetadata,
            },
          };
          chrome.runtime.sendMessage(captureMessage);
          if (shouldDismiss) dismiss();
        });
      };
      img.src = screenshotUrl;
    },
    [screenshotUrl, hasAnyContent, strokes, comments, selections, htmlSnippets, placedImages, dismiss],
  );

  // Track action order for undo: 'stroke' or 'comment'
  const actionHistory = useRef<Array<'stroke' | 'comment' | 'selection' | 'image'>>([]);

  const handleCanvasUndo = useCallback(() => {
    const lastAction = actionHistory.current.pop();
    if (lastAction === 'comment') {
      setComments(prev => prev.slice(0, -1));
    } else if (lastAction === 'stroke') {
      setStrokes(prev => prev.slice(0, -1));
    } else if (lastAction === 'selection') {
      setSelections(prev => prev.slice(0, -1));
      setHtmlSnippets(prev => prev.slice(0, -1));
      setCapturedElements(prev => prev.slice(0, -1));
    } else if (lastAction === 'image') {
      setPlacedImages(prev => prev.slice(0, -1));
    }
  }, []);

  // Helper to place an image on the canvas
  const placeImageFromDataUrl = useCallback((dataUrl: string, x?: number, y?: number) => {
    const img = new Image();
    img.onload = () => {
      // Scale down if too large (max 200px wide)
      const maxW = 200;
      const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      setPlacedImages(prev => [
        ...prev,
        {
          x: x ?? 20,
          y: y ?? 20,
          width: w,
          height: h,
          dataUrl,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          order: ++orderCounter.current,
        },
      ]);
      actionHistory.current.push('image');
    };
    img.src = dataUrl;
  }, []);

  const placeImageFromFile = useCallback(
    (file: File, x?: number, y?: number) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          placeImageFromDataUrl(reader.result, x, y);
        }
      };
      reader.readAsDataURL(file);
    },
    [placeImageFromDataUrl],
  );

  // Paste handler (Cmd+V)
  useEffect(() => {
    if (state !== 'selecting') return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) placeImageFromFile(file);
          return;
        }
      }
    };
    document.addEventListener('paste', handlePaste, true);
    return () => document.removeEventListener('paste', handlePaste, true);
  }, [state, placeImageFromFile]);

  // Focus the backdrop when overlay opens so it receives keyboard events
  useEffect(() => {
    if (state === 'selecting' && backdropRef.current) {
      backdropRef.current.focus();
    }
  }, [state]);

  // Block keyboard events on the HOST page when overlay is active.
  // The shadow DOM init already blocks events FROM the shadow DOM,
  // but if focus is on the host page, events bypass the shadow DOM entirely.
  // This catches those and prevents them from triggering host page shortcuts.
  useEffect(() => {
    if (state === 'idle') return;
    const blockHostKeys = (e: KeyboardEvent) => {
      // Cmd+Escape dismisses overlay regardless of focus location
      if (e.key === 'Escape' && e.metaKey) {
        dismiss();
        return;
      }
      // Allow browser shortcuts (Cmd+T, Cmd+R, Cmd+W, etc.) but intercept Cmd+Z and Cmd+C
      if ((e.metaKey || e.ctrlKey) && e.key !== 'z' && e.key !== 'c') return;
      // Allow F-keys
      if (e.key.startsWith('F') && e.key.length <= 3) return;
      // Block everything else from reaching host page handlers
      e.stopPropagation();
    };
    // Use bubble phase on document so it fires AFTER the shadow DOM's
    // capture-phase interception — this only catches events that
    // originated on the host page (not from shadow DOM)
    document.addEventListener('keydown', blockHostKeys, false);
    document.addEventListener('keyup', blockHostKeys, false);
    return () => {
      document.removeEventListener('keydown', blockHostKeys, false);
      document.removeEventListener('keyup', blockHostKeys, false);
    };
  }, [state]);

  // Keyboard shortcuts — attached to backdrop ref so they work inside shadow DOM
  useEffect(() => {
    if (state === 'idle') return;
    const el = backdropRef.current;
    if (!el) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Cmd+Escape closes the overlay entirely
        if (e.metaKey) {
          dismiss();
          return;
        }
        // Plain Escape cancels current action (e.g. editing comment)
        if (editingCommentRef.current) {
          setEditingComment(null);
          return;
        }
        return;
      }
      // Undo (all modes)
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        handleCanvasUndo();
        return;
      }

      // Check if user is actively typing in a textarea or contentEditable (comment input)
      const target = e.target as HTMLElement;
      const active = (el.getRootNode() as ShadowRoot)?.activeElement as HTMLElement | null;
      const isTyping =
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'INPUT' ||
        target.isContentEditable ||
        active?.tagName === 'TEXTAREA' ||
        active?.tagName === 'INPUT' ||
        active?.isContentEditable ||
        !!editingCommentRef.current;

      // Copy annotated canvas to clipboard (Ctrl+C / Cmd+C) — skip when typing so text copy still works
      if (!isTyping && (e.metaKey || e.ctrlKey) && e.key === 'c') {
        e.preventDefault();
        copyCanvasToClipboard();
        return;
      }

      // D/S/C/I/V tool switching (when not typing)
      if (!isTyping) {
        if (e.key === 'v' || e.key === 'V') {
          e.preventDefault();
          setRecordingPointerMode(true);
          return;
        }
        if (e.key === 'd' || e.key === 'D') {
          e.preventDefault();
          setRecordingPointerMode(false);
          setActiveTool('pencil');
          setCanvasSubTool('draw');
          setEditingComment(null);
          chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'pencil' } });
          return;
        }
        if (e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          setActiveTool('pencil');
          setCanvasSubTool('text');
          setEditingComment(null);
          chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'pencil' } });
          return;
        }
        if (e.key === 'i' || e.key === 'I') {
          e.preventDefault();
          setActiveTool('pencil');
          setCanvasSubTool('image');
          setEditingComment(null);
          chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'pencil' } });
          return;
        }
        if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          setActiveTool('select');
          setEditingComment(null);
          chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'select' } });
          return;
        }
        if (e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          setActiveTool('eraser');
          setEditingComment(null);
          if (recordingModeRef.current) setRecordingPointerMode(false);
          chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'eraser' } });
          return;
        }
      }
    };
    // Use capture phase on the backdrop element
    el.addEventListener('keydown', handleKeyDown, true);
    return () => el.removeEventListener('keydown', handleKeyDown, true);
  }, [state, dismiss, handleCanvasUndo, handleDone, copyCanvasToClipboard]);

  // Recording mode: global keyboard shortcuts (V for pointer, D for draw)
  // Uses window + capture phase so it works even when the overlay has pointer-events:none
  useEffect(() => {
    if (!recordingMode || state !== 'selecting') return;
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.key === 'v' || e.key === 'V') {
        e.preventDefault();
        e.stopPropagation();
        setRecordingPointerMode(true);
      }
      if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        e.stopPropagation();
        setRecordingPointerMode(false);
        setActiveTool('pencil');
        setCanvasSubTool('draw');
      }
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        e.stopPropagation();
        setRecordingPointerMode(false);
        setActiveTool('eraser');
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [recordingMode, state]);

  // Pencil tool mouse handlers
  useEffect(() => {
    if (state !== 'selecting' || activeTool !== 'pencil') return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!isPencilDrawing.current || !imgRef.current) return;
      const rect = imgRef.current.getBoundingClientRect();
      let x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      let y = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
      // In recording mode, store document-relative coords so strokes persist across scroll
      if (recordingModeRef.current) {
        x += window.scrollX;
        y += window.scrollY;
      }

      setCurrentStroke(prev => {
        if (!prev) return prev;

        let updated: Stroke;
        if (e.shiftKey && strokeOriginRef.current) {
          // Shift held: constrain to straight line from origin
          const snapped = snapToAxis(strokeOriginRef.current, { x, y });
          updated = { ...prev, points: [strokeOriginRef.current, snapped] };
        } else {
          // Freehand mode — skip points too close to the last to reduce jitter
          const last = prev.points[prev.points.length - 1];
          const dx = x - last.x;
          const dy = y - last.y;
          if (dx * dx + dy * dy < 4) return prev; // < 2px distance
          updated = { ...prev, points: [...prev.points, { x, y }] };
        }

        // Redraw immediately for real-time feedback
        redrawPencilCanvas(strokes, updated);
        return updated;
      });
    };

    const handleMouseUp = () => {
      if (!isPencilDrawing.current) return;
      isPencilDrawing.current = false;
      strokeOriginRef.current = null;

      setCurrentStroke(prev => {
        if (prev && prev.points.length >= 2) {
          setStrokes(s => [...s, prev]);
          actionHistory.current.push('stroke');
        }
        return null;
      });
    };

    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mouseup', handleMouseUp, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('mouseup', handleMouseUp, true);
    };
  }, [state, activeTool, strokes, redrawPencilCanvas]);

  const finishDrag = useCallback(
    async (endX: number, endY: number) => {
      // Flag that a drag just completed so the backdrop click handler won't dismiss
      justFinishedDrag.current = true;
      requestAnimationFrame(() => {
        justFinishedDrag.current = false;
      });

      const start = dragStartRef.current;
      if (!start || !screenshotUrl || !imgRef.current) {
        isDragging.current = false;
        dragStartRef.current = null;
        dragCurrentRef.current = null;
        forceRender(n => n + 1);
        return;
      }

      const x = Math.min(start.x, endX);
      const y = Math.min(start.y, endY);
      const width = Math.abs(endX - start.x);
      const height = Math.abs(endY - start.y);

      isDragging.current = false;
      dragStartRef.current = null;
      dragCurrentRef.current = null;

      if (width < 10 || height < 10) {
        forceRender(n => n + 1);
        return;
      }

      const selectedRegion = { x, y, width, height };

      // In recording mode coords are document-relative absolute pixels — we
      // want the selection pinned to the page, not the viewport, so the
      // recording captures it sliding off-screen as the user scrolls. In
      // screenshot mode coords are relative to the (fixed-size) screenshot,
      // so we store as fractions for resilience to display-size changes.
      const imgRect = imgRef.current.getBoundingClientRect();
      const newSelection = recordingModeRef.current
        ? {
            x: selectedRegion.x,
            y: selectedRegion.y,
            width: selectedRegion.width,
            height: selectedRegion.height,
            color: strokeColorRef.current,
          }
        : {
            x: selectedRegion.x / imgRect.width,
            y: selectedRegion.y / imgRect.height,
            width: selectedRegion.width / imgRect.width,
            height: selectedRegion.height / imgRect.height,
            color: strokeColorRef.current,
          };
      setSelections(prev => [...prev, newSelection]);
      actionHistory.current.push('selection');

      // Try to get HTML snippet at center of selection
      try {
        const imgRect = imgRef.current.getBoundingClientRect();
        const centerX = x + width / 2 + imgRect.left;
        const centerY = y + height / 2 + imgRect.top;
        const snippetResponse = await chrome.runtime.sendMessage({
          type: 'GET_HTML_SNIPPET',
          payload: { x: centerX, y: centerY },
        });
        if (snippetResponse?.html) {
          setHtmlSnippets(prev => [...prev, snippetResponse.html]);
        }
      } catch {
        // Snippet extraction is optional
      }

      // Stay on select tool so user can make additional selections
      forceRender(n => n + 1);
    },
    [screenshotUrl],
  );

  // Document-level mousemove/mouseup for reliable drag tracking (select tool).
  // In recording mode, dragStart was stored document-relative (mousedown adds
  // scrollX/Y) so we have to add scroll here too — otherwise width/height
  // computed from (end - start) flip sign whenever scroll > 0, which shows up
  // as the selection rectangle inverting on release.
  useEffect(() => {
    if (state !== 'selecting' || activeTool !== 'select') return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current || !imgRef.current) return;
      const rect = imgRef.current.getBoundingClientRect();
      let x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      let y = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
      if (recordingModeRef.current) {
        x += window.scrollX;
        y += window.scrollY;
      }
      dragCurrentRef.current = { x, y };
      forceRender(n => n + 1);
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (!isDragging.current || !imgRef.current) return;
      const rect = imgRef.current.getBoundingClientRect();
      let x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
      let y = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
      if (recordingModeRef.current) {
        x += window.scrollX;
        y += window.scrollY;
      }
      finishDrag(x, y);
    };

    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mouseup', handleMouseUp, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('mouseup', handleMouseUp, true);
    };
  }, [state, activeTool, finishDrag]);

  // Comment dragging
  useEffect(() => {
    if (draggingCommentIndex === null) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!imgRef.current) return;
      const rect = imgRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left - dragCommentOffset.current.dx;
      const y = e.clientY - rect.top - dragCommentOffset.current.dy;
      setComments(prev => prev.map((c, i) => (i === draggingCommentIndex ? { ...c, x, y } : c)));
    };

    const handleMouseUp = () => {
      setDraggingCommentIndex(null);
    };

    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mouseup', handleMouseUp, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('mouseup', handleMouseUp, true);
    };
  }, [draggingCommentIndex]);

  // Selection dragging — convert mouse position to the storage coord system
  // for that selection (fraction of imgRect in screenshot mode, document
  // pixels in recording mode).
  useEffect(() => {
    if (draggingSelectionIndex === null) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!imgRef.current) return;
      const rect = imgRef.current.getBoundingClientRect();
      const mxRel = e.clientX - rect.left - dragSelectionOffset.current.dx;
      const myRel = e.clientY - rect.top - dragSelectionOffset.current.dy;
      setSelections(prev =>
        prev.map((sel, i) => {
          if (i !== draggingSelectionIndex) return sel;
          if (recordingModeRef.current) {
            return { ...sel, x: mxRel + window.scrollX, y: myRel + window.scrollY };
          }
          return { ...sel, x: mxRel / Math.max(rect.width, 1), y: myRel / Math.max(rect.height, 1) };
        }),
      );
    };
    const handleMouseUp = () => setDraggingSelectionIndex(null);
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mouseup', handleMouseUp, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('mouseup', handleMouseUp, true);
    };
  }, [draggingSelectionIndex]);

  // Image dragging
  useEffect(() => {
    if (draggingImageIndex === null) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!imgRef.current) return;
      const rect = imgRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left - dragImageOffset.current.dx;
      const y = e.clientY - rect.top - dragImageOffset.current.dy;
      setPlacedImages(prev => prev.map((pi, i) => (i === draggingImageIndex ? { ...pi, x, y } : pi)));
    };
    const handleMouseUp = () => setDraggingImageIndex(null);
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mouseup', handleMouseUp, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('mouseup', handleMouseUp, true);
    };
  }, [draggingImageIndex]);

  // Image resizing
  useEffect(() => {
    if (resizingImageIndex === null) return;
    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - resizeStart.current.mouseX;
      // Maintain aspect ratio based on horizontal movement
      const newW = Math.max(30, resizeStart.current.w + dx);
      const aspect = resizeStart.current.h / resizeStart.current.w;
      const newH = newW * aspect;
      setPlacedImages(prev =>
        prev.map((pi, i) => (i === resizingImageIndex ? { ...pi, width: newW, height: newH } : pi)),
      );
    };
    const handleMouseUp = () => setResizingImageIndex(null);
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('mouseup', handleMouseUp, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('mouseup', handleMouseUp, true);
    };
  }, [resizingImageIndex]);

  // Inspect tool: highlight elements on hover, capture on click
  useEffect(() => {
    if (!inspectActive) return;

    const handleMouseMove = (e: MouseEvent) => {
      // Get element under cursor (skip our own overlay elements)
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el || el.closest('[data-vir-inspect]')) {
        setInspectHighlight(null);
        setInspectElInfo('');
        inspectHoveredEl.current = null;
        return;
      }
      inspectHoveredEl.current = el;
      const rect = el.getBoundingClientRect();
      setInspectHighlight(rect);

      // Build element info string: tag.class1.class2 · WxH
      const tag = el.tagName.toLowerCase();
      const classes = [...el.classList]
        .slice(0, 3)
        .map(c => `.${c.length > 20 ? c.slice(0, 20) + '…' : c}`)
        .join('');
      const id = el.id ? `#${el.id.length > 20 ? el.id.slice(0, 20) + '…' : el.id}` : '';
      const size = `${Math.round(rect.width)}×${Math.round(rect.height)}`;
      setInspectElInfo(`${tag}${id}${classes} · ${size}`);
    };

    const handleClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const el = inspectHoveredEl.current;
      if (!el || !screenshotUrl) return;

      const rect = el.getBoundingClientRect();
      const region = {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      };

      // Get HTML snippet (minified)
      const tag = el.tagName.toLowerCase();
      let html = el.outerHTML
        .replace(/\n\s*\n/g, '\n')
        .replace(/^\s+/gm, '  ')
        .replace(/\s{2,}/g, ' ')
        .replace(/>\s+</g, '>\n  <')
        .trim();
      if (html.length > 1500) {
        const tagMatch = html.match(/^<[^>]+>/);
        if (tagMatch) {
          const inner = (el.textContent ?? '').trim().slice(0, 200);
          html = `${tagMatch[0]}\n  ${inner}${inner.length >= 200 ? '...' : ''}\n</${tag}>`;
        } else {
          html = html.slice(0, 1500) + '...';
        }
      }
      // Store the selection as viewport-fraction coords (0-1 range)
      // so they can be scaled to any display size of the screenshot
      setSelections(prev => [
        ...prev,
        {
          x: region.x / window.innerWidth,
          y: region.y / window.innerHeight,
          width: region.width / window.innerWidth,
          height: region.height / window.innerHeight,
          color: strokeColorRef.current,
        },
      ]);
      setHtmlSnippets(prev => [...prev, html]);
      actionHistory.current.push('selection');

      // Store element info for display (reuses `tag` from above)
      const elId = el.id ? `#${el.id}` : '';
      const classes = [...el.classList]
        .slice(0, 3)
        .map(c => `.${c.length > 25 ? c.slice(0, 25) + '…' : c}`)
        .join('');
      const size = `${Math.round(rect.width)}×${Math.round(rect.height)}`;
      setCapturedElements(prev => [...prev, `${tag}${elId}${classes} · ${size}`]);

      // Exit inspect mode, enter canvas overlay with captured element
      setInspectActive(false);
      setInspectHighlight(null);
      inspectHoveredEl.current = null;
      setActiveTool('pencil');
      setCanvasSubTool('text');
      setState('selecting');
      chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'pencil' } });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.metaKey) {
          // Cmd+Escape dismisses the entire overlay
          dismiss();
          return;
        }
        // Plain Escape exits inspect mode
        setInspectActive(false);
        setInspectHighlight(null);
        inspectHoveredEl.current = null;
      }
    };

    // Use capture phase to intercept before page handlers
    document.addEventListener('mousemove', handleMouseMove, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [inspectActive, screenshotUrl]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLImageElement | HTMLDivElement>) => {
      if (state !== 'selecting') return;
      // Cursor tool is move-only — clicks on the canvas/screenshot do nothing
      // so the user can grab existing comments / images / selections (each has
      // its own onMouseDown that stops propagation) without accidentally
      // starting a drag-select or drawing a stroke.
      if (activeTool === 'cursor') return;
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      // In recording mode, store document-relative coords
      if (recordingModeRef.current) {
        pos.x += window.scrollX;
        pos.y += window.scrollY;
      }

      // Eraser: hit-test the click against existing strokes; remove the
      // topmost one under the cursor. Strokes are stored in the same coord
      // system pos uses, so we can hit-test directly.
      if (activeTool === 'eraser') {
        const idx = findStrokeAt(strokes, pos.x, pos.y);
        if (idx !== -1) {
          setStrokes(prev => prev.filter((_, j) => j !== idx));
        }
        return;
      }

      if (activeTool === 'pencil') {
        if (canvasSubTool === 'image') {
          // Open file picker on click
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = 'image/*';
          input.onchange = () => {
            const file = input.files?.[0];
            if (file) placeImageFromFile(file, pos.x, pos.y);
          };
          input.click();
          return;
        }
        if (canvasSubTool === 'text') {
          // Place a text comment at click position
          setEditingComment(pos);
          setTimeout(() => commentInputRef.current?.focus(), 0);
          return;
        }
        isPencilDrawing.current = true;
        strokeOriginRef.current = pos;
        setCurrentStroke({ points: [pos], color: strokeColor, width: strokeWidth });
        return;
      }

      // Select tool
      isDragging.current = true;
      dragStartRef.current = pos;
      dragCurrentRef.current = pos;
      forceRender(n => n + 1);
    },
    [state, activeTool, strokeColor, strokeWidth, canvasSubTool, placeImageFromFile, strokes],
  );

  strokeColorRef.current = strokeColor;
  stateRef.current = state;
  screenshotUrlRef.current = screenshotUrl;
  editingCommentRef.current = editingComment;
  handleDoneRef.current = handleDone;
  const overlayActive = state !== 'idle' && screenshotUrl;

  const dragStart = dragStartRef.current;
  const dragCurrent = dragCurrentRef.current;
  const dragSelection =
    activeTool === 'select' && isDragging.current && dragStart && dragCurrent
      ? {
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          width: Math.abs(dragCurrent.x - dragStart.x),
          height: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  const handleBackdropClick = () => {
    // Close any editing comment first
    if (editingComment) {
      setEditingComment(null);
      return;
    }
    if (state === 'selecting' && !isDragging.current && !justFinishedDrag.current && !isPencilDrawing.current) {
      // Don't dismiss if there's existing content
      if (activeTool === 'pencil' && (strokes.length > 0 || comments.length > 0)) return;
      if (activeTool === 'select' && selections.length > 0) return;
      dismiss();
    }
  };

  const hasCanvasContent = strokes.length > 0 || comments.length > 0 || selections.length > 0;

  const isPencilMode = activeTool === 'pencil' && state === 'selecting';

  // Detect Shopify preview bar and measure its height to position toolbar above it
  const getToolbarBottom = (): string => {
    if (typeof document === 'undefined') return '24px';
    // Shopify preview bar is typically an iframe or div at the bottom
    const previewBar =
      document.querySelector('#PBarNextFrameWrapper') ??
      document.querySelector('#preview-bar-iframe') ??
      document.querySelector('[id*="preview-bar"]') ??
      document.querySelector('iframe[src*="preview_bar"]') ??
      document.querySelector('iframe[src*="preview-bar"]');
    if (previewBar) {
      const rect = previewBar.getBoundingClientRect();
      if (rect.bottom > window.innerHeight - 120) {
        return `${window.innerHeight - rect.top + 16}px`;
      }
    }
    // Fallback: if URL has preview_theme_id, assume a bar exists
    if (window.location.search.includes('preview_theme_id')) {
      return '110px';
    }
    return '24px';
  };
  const toolbarBottom = getToolbarBottom();
  // Shrink the screenshot/modal when the toolbar gets pushed up (e.g.
  // Shopify preview bar adds ~86px of bottom chrome). The screenshot is
  // centered in the backdrop, so capping its max-height by the same amount
  // the toolbar moved up automatically leaves matching breathing room at
  // the top — no positional juggling needed.
  const toolbarBottomPx = parseInt(toolbarBottom, 10) || 24;
  const screenshotShrink = Math.max(0, toolbarBottomPx - 24);
  const screenshotMaxHeight = `calc(85vh - ${screenshotShrink}px)`;
  const strokeColors = getStrokeColors();
  const overlayMuted = overlayTheme.textTertiary ?? overlayTheme.textSecondary;
  const overlayControlHover = overlayTheme.interactionHover ?? 'rgba(255, 255, 255, 0.08)';
  const isLightTheme = overlayTheme.surface.startsWith('#f') || overlayTheme.surface.startsWith('#e');
  const toolActiveBg = isLightTheme ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.1)';
  const toolbarShadow = isLightTheme
    ? '0 8px 32px rgba(0,0,0,0.1), 0 0 0 1px rgba(0,0,0,0.06) inset'
    : '0 12px 40px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.04) inset';

  // Shared comment pill styles — used by both saved comments and the editing textarea
  const commentPillStyle: React.CSSProperties = {
    padding: '6px 10px',
    borderRadius: 6,
    fontSize: 13,
    fontWeight: 500,
    fontFamily: UI_FONT_STACK,
    border: '1px solid rgba(255,255,255,0.3)',
    lineHeight: '18px',
    boxSizing: 'border-box',
  };

  return (
    <>
      {/* Theme-switch blur overlay — fades in/out when side panel theme changes */}
      <div
        data-vir-theme-blur
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 2147483644,
          backdropFilter: 'blur(14px) saturate(0.6)',
          WebkitBackdropFilter: 'blur(14px) saturate(0.6)',
          backgroundColor: 'rgba(0,0,0,0.06)',
          pointerEvents: 'none',
          opacity: pageBlurring ? 1 : 0,
          transition: 'opacity 180ms ease-in-out',
        }}
      />

      {/* Inspect mode: inject cursor style on the page */}
      {inspectActive && <style>{`* { cursor: ${CURSOR_SELECT.replace(/"/g, "'")} !important; }`}</style>}

      {/* Inspect mode highlight overlay */}
      {inspectActive && inspectHighlight && (
        <div
          data-vir-inspect
          style={{
            position: 'fixed',
            left: inspectHighlight.left - 2,
            top: inspectHighlight.top - 2,
            width: inspectHighlight.width + 4,
            height: inspectHighlight.height + 4,
            border: `2px solid ${overlayTheme.accent}`,
            borderRadius: 4,
            background: `${overlayTheme.accent}14`,
            pointerEvents: 'none',
            zIndex: 2147483646,
            transition: 'all 0.1s ease-out',
          }}
        />
      )}
      {inspectActive && (
        <div
          data-vir-inspect
          style={{
            position: 'fixed',
            top: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: overlayTheme.surface,
            border: `1px solid ${overlayTheme.border}`,
            borderRadius: 12,
            padding: '8px 16px',
            fontSize: 13,
            fontFamily: UI_FONT_STACK,
            color: overlayTheme.textSecondary,
            zIndex: 2147483647,
            pointerEvents: 'none',
            boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            whiteSpace: 'nowrap',
          }}>
          {inspectElInfo ? (
            <>
              <span style={{ color: overlayTheme.textPrimary, fontFamily: 'monospace, monospace', fontSize: 12 }}>
                {inspectElInfo}
              </span>
              <span style={{ opacity: 0.4, margin: '0 6px' }}>·</span>
              <span style={{ opacity: 0.5 }}>Click to select · ⌘Esc to close</span>
            </>
          ) : (
            <>
              Click an element to report · <span style={{ opacity: 0.5 }}>⌘Esc to close</span>
            </>
          )}
        </div>
      )}

      {overlayActive && (
        <div
          ref={backdropRef}
          tabIndex={-1}
          style={{
            ...styles.backdrop,
            outline: 'none',
            ...(recordingMode
              ? {
                  backgroundColor: 'transparent',
                  backdropFilter: 'none',
                  WebkitBackdropFilter: 'none',
                  pointerEvents: 'none',
                }
              : {}),
          }}
          onClick={recordingMode ? undefined : handleBackdropClick}
          onKeyDown={e => {
            if (e.key === 'Escape' && e.metaKey) {
              dismiss();
            }
            e.stopPropagation();
          }}
          onKeyUp={e => e.stopPropagation()}
          onKeyPress={e => e.stopPropagation()}>
          {!recordingMode && (
            <button
              style={{
                ...styles.closeButton,
                background: overlayTheme.surface,
                color: overlayTheme.textPrimary,
                border: `1px solid ${overlayTheme.border}`,
                borderRadius: '12px',
              }}
              className="vir-close"
              onClick={dismiss}
              aria-label="Close overlay">
              <span style={{ fontSize: 13, fontWeight: 500, color: overlayTheme.textSecondary }}>Close</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path
                  d="M6.25 6.25L17.75 17.75M17.75 6.25L6.25 17.75"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}

          {/* Captured element info bar */}
          {capturedElements.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: 16,
                left: 60,
                right: 60,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                justifyContent: 'center',
                zIndex: 2,
                pointerEvents: 'none',
              }}>
              {capturedElements.map((info, i) => (
                <div
                  key={i}
                  style={{
                    background: overlayTheme.surface,
                    border: `1px solid ${overlayTheme.border}`,
                    borderRadius: 8,
                    padding: '5px 12px',
                    fontSize: 11,
                    fontFamily: 'monospace, monospace',
                    color: overlayTheme.textPrimary,
                    boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
                    whiteSpace: 'nowrap',
                  }}>
                  {info}
                </div>
              ))}
            </div>
          )}

          <div
            style={
              recordingMode
                ? {
                    position: 'fixed',
                    inset: 0,
                    pointerEvents: recordingPointerMode ? 'none' : 'auto',
                  }
                : { ...styles.screenshotContainer, maxHeight: screenshotMaxHeight }
            }
            onClick={e => {
              if (!recordingMode) e.stopPropagation();
            }}
            role="presentation"
            onDragOver={e => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={e => {
              e.preventDefault();
              e.stopPropagation();
              const file = e.dataTransfer.files[0];
              if (file?.type.startsWith('image/')) {
                const rect = imgRef.current?.getBoundingClientRect();
                const x = rect ? e.clientX - rect.left : 20;
                const y = rect ? e.clientY - rect.top : 20;
                placeImageFromFile(file, x, y);
              }
            }}>
            {recordingMode ? (
              <div
                ref={imgRef as React.RefObject<HTMLDivElement>}
                style={{
                  width: '100vw',
                  height: '100vh',
                  cursor:
                    activeTool === 'eraser'
                      ? CURSOR_ERASER
                      : activeTool === 'select'
                        ? CURSOR_SELECT
                        : canvasSubTool === 'draw'
                          ? CURSOR_DRAW
                          : canvasSubTool === 'text'
                            ? CURSOR_COMMENT
                            : 'crosshair',
                }}
                onMouseDown={handleMouseDown}
              />
            ) : (
              <img
                ref={imgRef}
                src={screenshotUrl!}
                alt="Page screenshot"
                style={{
                  ...styles.screenshot,
                  maxHeight: screenshotMaxHeight,
                  cursor:
                    activeTool === 'eraser'
                      ? CURSOR_ERASER
                      : activeTool === 'select'
                        ? CURSOR_SELECT
                        : isPencilMode && canvasSubTool === 'draw'
                          ? CURSOR_DRAW
                          : isPencilMode && canvasSubTool === 'text'
                            ? CURSOR_COMMENT
                            : isPencilMode && canvasSubTool === 'image'
                              ? CURSOR_IMAGE
                              : 'crosshair',
                }}
                draggable={false}
                onMouseDown={handleMouseDown}
                onLoad={() => forceRender(n => n + 1)}
              />
            )}

            {/* Drawing overlay canvas (visible in all modes to show strokes) */}
            {state === 'selecting' && (
              <canvas
                ref={pencilCanvasRef}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  pointerEvents: 'none',
                  zIndex: 5,
                  borderRadius: '14px',
                }}
              />
            )}

            {/* Stored selection rectangles. In screenshot mode they're stored
                as fractions of the screenshot, so we scale to the displayed
                image. In recording mode they're stored as document-relative
                absolute pixels and rendered minus the current scroll, so they
                stick to page content while the user scrolls during the take. */}
            {selections.map((sel, i) => {
              const imgEl = imgRef.current;
              const iw = imgEl?.clientWidth ?? 1;
              const ih = imgEl?.clientHeight ?? 1;
              const left = recordingMode ? sel.x - recordingScroll.x : sel.x * iw;
              const top = recordingMode ? sel.y - recordingScroll.y : sel.y * ih;
              const width = recordingMode ? sel.width : sel.width * iw;
              const height = recordingMode ? sel.height : sel.height * ih;
              const isHovered = hoveredSelectionIndex === i;
              const isDraggingThis = draggingSelectionIndex === i;
              return (
                <div
                  key={`sel-${i}`}
                  onMouseEnter={() => setHoveredSelectionIndex(i)}
                  onMouseLeave={() => setHoveredSelectionIndex(prev => (prev === i ? null : prev))}
                  onMouseDown={e => {
                    e.stopPropagation();
                    e.preventDefault();
                    // Offset of click point relative to the selection's rendered top-left.
                    const rect = imgRef.current?.getBoundingClientRect();
                    dragSelectionOffset.current = {
                      dx: e.clientX - (rect?.left ?? 0) - left,
                      dy: e.clientY - (rect?.top ?? 0) - top,
                    };
                    setDraggingSelectionIndex(i);
                  }}
                  style={{
                    position: 'absolute',
                    left,
                    top,
                    width,
                    height,
                    border: `2px dashed ${sel.color}`,
                    backgroundColor: `${sel.color}20`,
                    pointerEvents: 'auto',
                    cursor: isDraggingThis ? 'grabbing' : 'grab',
                    userSelect: 'none',
                    zIndex: isDraggingThis ? 9999 : undefined,
                  }}>
                  {isHovered && (
                    <button
                      type="button"
                      onMouseDown={e => {
                        e.stopPropagation();
                        e.preventDefault();
                      }}
                      onClick={e => {
                        e.stopPropagation();
                        setSelections(prev => prev.filter((_, j) => j !== i));
                        setHoveredSelectionIndex(null);
                      }}
                      title="Delete selection"
                      aria-label="Delete selection"
                      style={getDeleteBubbleStyle(overlayTheme.accent)}>
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                        <path d="M2 2L8 8M8 2L2 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      </svg>
                    </button>
                  )}
                </div>
              );
            })}

            {/* Active drag selection */}
            {dragSelection && dragSelection.width > 0 && dragSelection.height > 0 && (
              <div
                style={{
                  position: 'absolute',
                  left: recordingMode ? dragSelection.x - recordingScroll.x : dragSelection.x,
                  top: recordingMode ? dragSelection.y - recordingScroll.y : dragSelection.y,
                  width: dragSelection.width,
                  height: dragSelection.height,
                  border: `2px dashed ${strokeColor}`,
                  backgroundColor: `${strokeColor}20`,
                  pointerEvents: 'none',
                }}
              />
            )}

            {/* Placed images */}
            {state === 'selecting' &&
              placedImages.map((pi, i) => (
                <div
                  key={`img-${i}`}
                  onMouseDown={e => {
                    e.stopPropagation();
                    e.preventDefault();
                    dragImageOffset.current = {
                      dx: e.clientX - (imgRef.current?.getBoundingClientRect().left ?? 0) - pi.x,
                      dy: e.clientY - (imgRef.current?.getBoundingClientRect().top ?? 0) - pi.y,
                    };
                    setDraggingImageIndex(i);
                  }}
                  style={{
                    position: 'absolute',
                    left: pi.x,
                    top: pi.y,
                    width: pi.width,
                    height: pi.height,
                    cursor: draggingImageIndex === i ? 'grabbing' : 'grab',
                    userSelect: 'none',
                    zIndex: draggingImageIndex === i ? 9999 : pi.order + 10,
                    border: '1px solid rgba(255,255,255,0.4)',
                    borderRadius: 4,
                    overflow: 'hidden',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                    // Explicit so it stays grabbable in recording mode where the
                    // overlay container has pointerEvents:'none' for page passthrough.
                    pointerEvents: 'auto',
                  }}>
                  <img
                    src={pi.dataUrl}
                    alt=""
                    draggable={false}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                  {/* Resize handle — diagonal grip lines */}
                  <div
                    onMouseDown={e => {
                      e.stopPropagation();
                      e.preventDefault();
                      resizeStart.current = { mouseX: e.clientX, mouseY: e.clientY, w: pi.width, h: pi.height };
                      setResizingImageIndex(i);
                    }}
                    style={{
                      position: 'absolute',
                      right: -1,
                      bottom: -1,
                      width: 16,
                      height: 16,
                      cursor: 'nwse-resize',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <path d="M9 1L1 9" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" strokeLinecap="round" />
                      <path d="M9 5L5 9" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>
              ))}

            {/* Placed comment bubbles (visible in all modes) */}
            {state === 'selecting' &&
              comments.map((comment, i) => (
                <div
                  key={i}
                  onMouseEnter={() => setHoveredCommentIndex(i)}
                  onMouseLeave={() => setHoveredCommentIndex(prev => (prev === i ? null : prev))}
                  onMouseDown={e => {
                    e.stopPropagation();
                    e.preventDefault();
                    dragCommentOffset.current = {
                      dx: e.clientX - (imgRef.current?.getBoundingClientRect().left ?? 0) - comment.x,
                      dy: e.clientY - (imgRef.current?.getBoundingClientRect().top ?? 0) - comment.y,
                    };
                    setDraggingCommentIndex(i);
                  }}
                  style={{
                    ...commentPillStyle,
                    position: 'absolute',
                    left: recordingMode ? comment.x - recordingScroll.x : comment.x,
                    top: recordingMode ? comment.y - recordingScroll.y : comment.y,
                    background: comment.color,
                    color: isLightColor(comment.color) ? '#000' : '#fff',
                    whiteSpace: 'pre-wrap',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                    maxWidth: 300,
                    cursor: draggingCommentIndex === i ? 'grabbing' : 'grab',
                    userSelect: 'none',
                    zIndex: draggingCommentIndex === i ? 9999 : comment.order + 10,
                    // Explicit so the comment stays grabbable in recording mode where the
                    // overlay container has pointerEvents:'none' for page passthrough.
                    pointerEvents: 'auto',
                  }}>
                  {hoveredCommentIndex === i && (
                    <button
                      type="button"
                      onMouseDown={e => {
                        e.stopPropagation();
                        e.preventDefault();
                      }}
                      onClick={e => {
                        e.stopPropagation();
                        setComments(prev => prev.filter((_, j) => j !== i));
                        setHoveredCommentIndex(null);
                      }}
                      title="Delete comment"
                      aria-label="Delete comment"
                      style={getDeleteBubbleStyle(overlayTheme.accent)}>
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                        <path d="M2 2L8 8M8 2L2 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      </svg>
                    </button>
                  )}
                  {comment.text}
                </div>
              ))}

            {/* Editing comment input */}
            {state === 'selecting' && editingComment && (
              <div
                style={{
                  position: 'absolute',
                  left: recordingMode ? editingComment.x - recordingScroll.x : editingComment.x,
                  top: recordingMode ? editingComment.y - recordingScroll.y : editingComment.y,
                  zIndex: 10,
                }}
                onClick={e => e.stopPropagation()}
                onKeyDown={e => e.stopPropagation()}
                onMouseDown={e => e.stopPropagation()}>
                <div
                  ref={commentInputRef}
                  contentEditable
                  suppressContentEditableWarning
                  data-placeholder="Comment…"
                  style={{
                    ...commentPillStyle,
                    background: strokeColor,
                    color: isLightColor(strokeColor) ? '#000' : '#fff',
                    outline: 'none',
                    minWidth: 60,
                    boxShadow: '0 2px 12px rgba(0,0,0,0.3)',
                    whiteSpace: 'pre',
                    cursor: 'text',
                    caretColor: isLightColor(strokeColor) ? '#000' : '#fff',
                    maxWidth: 400,
                    wordBreak: 'break-word',
                  }}
                  onKeyDown={e => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      const val = (e.target as HTMLDivElement).textContent?.trim() ?? '';
                      if (val) {
                        setComments(prev => [
                          ...prev,
                          {
                            x: editingComment.x,
                            y: editingComment.y,
                            text: val,
                            color: strokeColor,
                            order: ++orderCounter.current,
                          },
                        ]);
                        actionHistory.current.push('comment');
                        setEditingComment(null);
                      }
                    }
                    if (e.key === 'Escape') {
                      setEditingComment(null);
                    }
                  }}
                />
                <style>{`
                  [data-placeholder]:empty::before {
                    content: attr(data-placeholder);
                    color: ${isLightColor(strokeColor) ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.45)'};
                    pointer-events: none;
                  }
                `}</style>
              </div>
            )}
          </div>

          {/* Floating toolbar — Figma-style (visible in all overlay modes) */}
          {state === 'selecting' && (
            <div
              role="toolbar"
              aria-label="Drawing tools"
              style={{
                position: 'fixed',
                bottom: toolbarBottom,
                pointerEvents: 'auto',
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'flex',
                gap: '6px',
                padding: '10px',
                background: overlayTheme.surface,
                border: `1px solid ${overlayTheme.border}`,
                borderRadius: '18px',
                boxShadow: toolbarShadow,
                backdropFilter: 'blur(20px) saturate(1.02)',
                fontFamily: UI_FONT_STACK,
                zIndex: 2147483647,
                alignItems: 'center',
              }}
              onClick={e => e.stopPropagation()}
              onKeyDown={e => e.stopPropagation()}>
              <style>{`
                .tb-btn:hover:not([disabled]):not([data-active="true"]) {
                  background: ${overlayControlHover} !important;
                }
                .tb-btn[data-active="true"]:hover:not([disabled]) {
                  filter: brightness(${isLightTheme ? '0.88' : '1.15'});
                }
                .tb-btn:active:not([disabled]) {
                  transform: translateY(1px);
                }
                .tb-btn:focus-visible {
                  outline: 2px solid ${overlayTheme.accent};
                  outline-offset: 1px;
                  border-radius: 10px;
                }
                .vir-close:hover {
                  opacity: 0.75;
                  transform: translateY(-1px);
                }
                .vir-close:active {
                  opacity: 0.9;
                  transform: translateY(0);
                }
                .vir-close:focus-visible {
                  outline: 2px solid ${overlayTheme.accent};
                  outline-offset: 1px;
                  border-radius: 10px;
                }
              `}</style>
              {/* Tool toggle: Cursor / Select / Draw / Text */}
              <div role="group" aria-label="Tools" style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
                {/* Cursor — move placed elements. Clicks on the canvas do
                    nothing so the user can grab existing comments / images /
                    selections without accidentally drawing or selecting. In
                    recording mode also enables pointer-passthrough so the
                    page beneath receives clicks. */}
                <button
                  onClick={() => {
                    setActiveTool('cursor');
                    setEditingComment(null);
                    if (recordingModeRef.current) setRecordingPointerMode(true);
                    chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'cursor' } });
                  }}
                  title="Cursor — move placed elements (V)"
                  aria-label="Cursor"
                  aria-pressed={activeTool === 'cursor'}
                  data-active={activeTool === 'cursor' ? 'true' : undefined}
                  className="tb-btn"
                  style={{
                    height: 36,
                    borderRadius: '10px',
                    border: '1px solid transparent',
                    background: activeTool === 'cursor' ? toolActiveBg : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    transition: 'all 0.15s ease-out',
                    padding: '0 6px',
                    color: activeTool === 'cursor' ? overlayTheme.accent : overlayTheme.textSecondary,
                    fontFamily: UI_FONT_STACK,
                  }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M3.45158 4.72779L9.06387 20.5551C9.36964 21.4174 10.577 21.4503 10.9293 20.6059L13.6196 14.157C13.721 13.9138 13.9143 13.7205 14.1575 13.6191L20.6064 10.9288C21.4508 10.5765 21.4179 9.36915 20.5556 9.06338L4.72828 3.45109C3.93501 3.1698 3.17029 3.93452 3.45158 4.72779Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: activeTool === 'cursor' ? '#fff' : 'inherit',
                    }}>
                    V
                  </span>
                </button>
                {/* Select area — drag a region. Always visible. */}
                {
                  <button
                    onClick={() => {
                      setActiveTool('select');
                      setEditingComment(null);
                      if (recordingModeRef.current) setRecordingPointerMode(false);
                      chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'select' } });
                    }}
                    title="Select area (S)"
                    aria-label="Select area"
                    aria-pressed={activeTool === 'select'}
                    data-active={activeTool === 'select' ? 'true' : undefined}
                    className="tb-btn"
                    style={{
                      height: 36,
                      borderRadius: '10px',
                      border: '1px solid transparent',
                      background: activeTool === 'select' ? toolActiveBg : 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      transition: 'all 0.15s ease-out',
                      padding: '0 6px',
                      color: activeTool === 'select' ? overlayTheme.accent : overlayTheme.textSecondary,
                      fontFamily: UI_FONT_STACK,
                    }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M5.7 3.75V3.75C4.62304 3.75 3.75 4.62305 3.75 5.7V5.75M18.25 3.75V3.75C19.3546 3.75 20.25 4.64543 20.25 5.75V5.75M3.75 18.25V18.3C3.75 19.377 4.62304 20.25 5.7 20.25V20.25M18.25 20.25V20.25C19.3546 20.25 20.25 19.3546 20.25 18.25V18.25M10.25 3.75H13.75M20.25 10.25V13.75M13.75 20.25H10.25M3.75 13.75V10.25"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: activeTool === 'select' ? '#fff' : 'inherit',
                      }}>
                      S
                    </span>
                  </button>
                }
                {/* The recording-only Pointer (V) and Select (S) buttons that
                    used to live here were removed — the unified V (Cursor) and
                    S (Select area) above now handle both modes. */}
                <button
                  onClick={() => {
                    setRecordingPointerMode(false);
                    setActiveTool('pencil');
                    setCanvasSubTool('draw');
                    setEditingComment(null);
                    chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'pencil' } });
                  }}
                  title="Draw (D)"
                  aria-label="Draw"
                  aria-pressed={!recordingPointerMode && activeTool === 'pencil' && canvasSubTool === 'draw'}
                  data-active={
                    !recordingPointerMode && activeTool === 'pencil' && canvasSubTool === 'draw' ? 'true' : undefined
                  }
                  className="tb-btn"
                  style={{
                    height: 36,
                    borderRadius: '10px',
                    border: '1px solid transparent',
                    background:
                      !recordingPointerMode && activeTool === 'pencil' && canvasSubTool === 'draw'
                        ? toolActiveBg
                        : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    transition: 'all 0.15s ease-out',
                    padding: '0 6px',
                    color:
                      !recordingPointerMode && activeTool === 'pencil' && canvasSubTool === 'draw'
                        ? overlayTheme.accent
                        : overlayTheme.textSecondary,
                    fontFamily: UI_FONT_STACK,
                  }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M2.74609 13.5C10.9181 5.42183 14.2879 2.28083 16.2674 4.38617C19.0814 7.37874 4.62803 16.4615 8.62659 18.7676C11.9582 20.6876 17.3347 10.2123 19.5427 12.899C20.8453 14.4822 16.2674 17.9913 17.4862 19.7373C18.3221 20.9346 20.1133 19.7937 21.2468 18.7714"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                      color:
                        !recordingPointerMode && activeTool === 'pencil' && canvasSubTool === 'draw'
                          ? '#fff'
                          : 'inherit',
                    }}>
                    D
                  </span>
                </button>
                {/* Eraser — click a stroke to delete it. Sits next to Draw so
                    the create / undo pair feels related. */}
                <button
                  onClick={() => {
                    setActiveTool('eraser');
                    setEditingComment(null);
                    if (recordingModeRef.current) setRecordingPointerMode(false);
                    chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'eraser' } });
                  }}
                  title="Eraser — click a drawing to remove it (E)"
                  aria-label="Eraser"
                  aria-pressed={activeTool === 'eraser'}
                  data-active={activeTool === 'eraser' ? 'true' : undefined}
                  className="tb-btn"
                  style={{
                    height: 36,
                    borderRadius: '10px',
                    border: '1px solid transparent',
                    background: activeTool === 'eraser' ? toolActiveBg : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    transition: 'all 0.15s ease-out',
                    padding: '0 6px',
                    color: activeTool === 'eraser' ? overlayTheme.accent : overlayTheme.textSecondary,
                    fontFamily: UI_FONT_STACK,
                  }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M20.25 14.25L14.25 20.25H10L4.75 15L13 6.75C13.5523 6.19772 14.4477 6.19772 15 6.75L20.25 12C20.8023 12.5523 20.8023 13.4477 20.25 14.25Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path d="M14.5 20.25H20.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: activeTool === 'eraser' ? '#fff' : 'inherit',
                    }}>
                    E
                  </span>
                </button>
                <button
                  onClick={() => {
                    setRecordingPointerMode(false);
                    setActiveTool('pencil');
                    setCanvasSubTool('text');
                    chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'pencil' } });
                  }}
                  title="Comment (C)"
                  aria-label="Comment"
                  aria-pressed={activeTool === 'pencil' && canvasSubTool === 'text'}
                  data-active={activeTool === 'pencil' && canvasSubTool === 'text' ? 'true' : undefined}
                  className="tb-btn"
                  style={{
                    height: 36,
                    borderRadius: '10px',
                    border: '1px solid transparent',
                    background: activeTool === 'pencil' && canvasSubTool === 'text' ? toolActiveBg : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    transition: 'all 0.15s ease-out',
                    padding: '0 6px',
                    color:
                      activeTool === 'pencil' && canvasSubTool === 'text'
                        ? overlayTheme.accent
                        : overlayTheme.textSecondary,
                    fontFamily: UI_FONT_STACK,
                  }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M21.002 5.75C21.002 4.23122 19.7707 3 18.252 3H5.75195C4.23317 3 3.00195 4.23122 3.00195 5.75V21.75C3.00195 22.0226 3.14991 22.2738 3.38838 22.406C3.62684 22.5382 3.91825 22.5305 4.14945 22.386L7.90625 20.038C7.94598 20.0132 7.99189 20 8.03875 20H18.252C19.7707 20 21.002 18.7688 21.002 17.25V5.75ZM6.49976 11.5C6.49976 12.0523 6.94747 12.5 7.49976 12.5C8.05204 12.5 8.49976 12.0523 8.49976 11.5C8.49976 10.9477 8.05204 10.5 7.49976 10.5C6.94747 10.5 6.49976 10.9477 6.49976 11.5ZM10.9998 11.5C10.9998 12.0523 11.4475 12.5 11.9998 12.5C12.552 12.5 12.9998 12.0523 12.9998 11.5C12.9998 10.9477 12.552 10.5 11.9998 10.5C11.4475 10.5 10.9998 10.9477 10.9998 11.5ZM16.4998 12.5C15.9475 12.5 15.4998 12.0523 15.4998 11.5C15.4998 10.9477 15.9475 10.5 16.4998 10.5C17.052 10.5 17.4998 10.9477 17.4998 11.5C17.4998 12.0523 17.052 12.5 16.4998 12.5Z"
                      fill="currentColor"
                    />
                  </svg>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                      color: activeTool === 'pencil' && canvasSubTool === 'text' ? '#fff' : 'inherit',
                    }}>
                    C
                  </span>
                </button>
                <button
                  onClick={() => {
                    setActiveTool('pencil');
                    setCanvasSubTool('image');
                    chrome.runtime.sendMessage({ type: 'TOOL_SWITCHED', payload: { tool: 'pencil' } });
                  }}
                  title="Image (I)"
                  aria-label="Insert image"
                  aria-pressed={activeTool === 'pencil' && canvasSubTool === 'image'}
                  data-active={activeTool === 'pencil' && canvasSubTool === 'image' ? 'true' : undefined}
                  className="tb-btn"
                  style={{
                    height: 36,
                    borderRadius: '10px',
                    border: '1px solid transparent',
                    background: activeTool === 'pencil' && canvasSubTool === 'image' ? toolActiveBg : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    transition: 'all 0.15s ease-out',
                    padding: '0 6px',
                    color:
                      activeTool === 'pencil' && canvasSubTool === 'image'
                        ? overlayTheme.accent
                        : overlayTheme.textSecondary,
                    fontFamily: UI_FONT_STACK,
                  }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M12.875 8.75C12.875 7.43832 13.9383 6.375 15.25 6.375C16.5617 6.375 17.625 7.43832 17.625 8.75C17.625 10.0617 16.5617 11.125 15.25 11.125C13.9383 11.125 12.875 10.0617 12.875 8.75Z"
                      fill="currentColor"
                    />
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M5.75 3C4.23122 3 3 4.23122 3 5.75V18.25C3 19.7688 4.23122 21.0002 5.75 21.0002H18.25C19.6976 21.0002 20.884 19.8816 20.992 18.4616C20.9973 18.3918 21 18.3213 21 18.2502V5.75C21 4.23122 19.7688 3 18.25 3H5.75ZM19.5 12.7012V5.75C19.5 5.05964 18.9404 4.5 18.25 4.5H5.75C5.05964 4.5 4.5 5.05964 4.5 5.75V12.8997L6.3956 11.4815C6.40647 11.4734 6.41756 11.4656 6.42886 11.458C7.55152 10.7096 9.05135 10.8862 9.96947 11.8749C11.4437 13.4625 12.9814 14.7037 15 14.7037C16.9278 14.7037 18.1858 14.0134 19.4661 12.7342C19.4772 12.7228 19.4885 12.7118 19.5 12.7012Z"
                      fill="currentColor"
                    />
                  </svg>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: activeTool === 'pencil' && canvasSubTool === 'image' ? '#fff' : 'inherit',
                    }}>
                    I
                  </span>
                </button>
              </div>

              {/* Divider */}
              <div style={{ width: 1, height: 28, background: overlayTheme.border, margin: '0 8px' }} />

              {/* Stroke width presets */}
              <div
                role="group"
                aria-label="Stroke size"
                style={{ display: 'flex', gap: '2px', alignItems: 'center', padding: '0 4px' }}>
                {STROKE_WIDTHS.map(sw => (
                  <button
                    key={sw.value}
                    onClick={() => setStrokeWidth(sw.value)}
                    title={`${sw.label} stroke`}
                    aria-label={`Stroke size: ${sw.label}`}
                    aria-pressed={strokeWidth === sw.value}
                    data-active={strokeWidth === sw.value ? 'true' : undefined}
                    className="tb-btn"
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '9px',
                      border: '1px solid transparent',
                      background: strokeWidth === sw.value ? toolActiveBg : 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.15s ease-out',
                      padding: 0,
                    }}>
                    <div
                      style={{
                        width: sw.value + 4,
                        height: sw.value + 4,
                        borderRadius: '50%',
                        background: strokeWidth === sw.value ? overlayTheme.textPrimary : overlayMuted,
                        transition: 'all 0.15s ease-out',
                      }}
                    />
                  </button>
                ))}
              </div>

              {/* Divider */}
              <div style={{ width: 1, height: 28, background: overlayTheme.border, margin: '0 8px' }} />

              {/* Color swatches */}
              <div
                role="group"
                aria-label="Stroke color"
                style={{ display: 'flex', gap: '5px', alignItems: 'center', padding: '0 4px' }}>
                {strokeColors.map(color => (
                  <button
                    key={color}
                    onClick={() => setStrokeColor(color)}
                    title={color}
                    aria-label={`Color: ${color}`}
                    aria-pressed={strokeColor === color}
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      border: 'none',
                      background: color,
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'box-shadow 0.12s ease-out',
                      // Gap-ring: surface color creates the gap, swatch color traces the ring
                      boxShadow:
                        strokeColor === color ? `0 0 0 1.5px ${overlayTheme.surface}, 0 0 0 3px ${color}` : 'none',
                      flexShrink: 0,
                    }}
                  />
                ))}
              </div>

              {/* Divider */}
              <div style={{ width: 1, height: 28, background: overlayTheme.border, margin: '0 8px' }} />

              {/* Undo */}
              <button
                onClick={handleCanvasUndo}
                disabled={!hasCanvasContent}
                title="Undo (⌘Z)"
                className="tb-btn"
                style={{
                  background: 'transparent',
                  color: !hasCanvasContent ? overlayTheme.border : overlayTheme.textSecondary,
                  border: '1px solid transparent',
                  borderRadius: '10px',
                  width: 36,
                  height: 36,
                  fontSize: '15px',
                  fontFamily: UI_FONT_STACK,
                  cursor: !hasCanvasContent ? 'default' : 'pointer',
                  transition: 'all 0.15s ease-out',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M6.49985 5L3.20696 8.29289C2.81643 8.68342 2.81643 9.31658 3.20696 9.70711L6.49985 13"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M4 9H17.25C19.4591 9 21.25 10.7909 21.25 13V14.25C21.25 16.4591 19.4591 18.25 17.25 18.25H11.75"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {/* Copy to clipboard */}
              <button
                onClick={copyCanvasToClipboard}
                title={`Copy to clipboard (${navigator.platform?.includes('Mac') ? '⌘' : 'Ctrl+'}C)`}
                className="tb-btn"
                style={{
                  background: 'transparent',
                  color: overlayTheme.textSecondary,
                  border: '1px solid transparent',
                  borderRadius: '10px',
                  width: 36,
                  height: 36,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease-out',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M15.25 4.75H17.25C18.3546 4.75 19.25 5.64543 19.25 6.75V19.25C19.25 20.3546 18.3546 21.25 17.25 21.25H6.75C5.64543 21.25 4.75 20.3546 4.75 19.25V6.75C4.75 5.64543 5.64543 4.75 6.75 4.75H8.75M15.25 4.75V6.25C15.25 6.80228 14.8023 7.25 14.25 7.25H9.75C9.19772 7.25 8.75 6.80228 8.75 6.25V4.75M15.25 4.75C15.25 3.64543 14.3546 2.75 13.25 2.75H10.75C9.64543 2.75 8.75 3.64543 8.75 4.75"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="square"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          )}

          {activeTool === 'select' && !isDragging.current && !hasCanvasContent && (
            <div style={{ ...styles.hint, color: overlayTheme.textSecondary }}>Click and drag to select a region</div>
          )}
          {isPencilMode && !hasCanvasContent && !isPencilDrawing.current && !editingComment && (
            <div style={{ ...styles.hint, color: overlayTheme.textSecondary }}>
              {canvasSubTool === 'text'
                ? 'Click to place a comment'
                : canvasSubTool === 'image'
                  ? 'Click to upload, drag & drop, or ⌘V to paste an image'
                  : 'Draw on the screenshot to annotate'}
            </div>
          )}

          {/* Shift-hint tooltip for draw sub-tool */}
          {isPencilMode && canvasSubTool === 'draw' && shiftHintVisible && (
            <div
              style={{
                position: 'fixed',
                bottom: `calc(${toolbarBottom} + 56px)`,
                left: '50%',
                transform: 'translateX(-50%)',
                background: overlayTheme.surface,
                border: `1px solid ${overlayTheme.border}`,
                borderRadius: 10,
                padding: '6px 14px',
                fontSize: 12,
                fontFamily: UI_FONT_STACK,
                color: overlayTheme.textSecondary,
                zIndex: 2147483647,
                pointerEvents: 'auto',
                boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                opacity: shiftHintVisible ? 1 : 0,
                transition: 'opacity 0.3s ease-out',
              }}>
              <span>
                Hold{' '}
                <kbd
                  style={{
                    background: overlayTheme.accentLight,
                    border: `1px solid ${overlayTheme.border}`,
                    borderRadius: 4,
                    padding: '1px 5px',
                    fontSize: 11,
                    fontFamily: 'inherit',
                    color: overlayTheme.accent,
                  }}>
                  Shift
                </kbd>{' '}
                to draw straight lines
              </span>
              <button
                onClick={e => {
                  e.stopPropagation();
                  setShiftHintVisible(false);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: overlayTheme.textSecondary,
                  cursor: 'pointer',
                  padding: '0 0 0 2px',
                  fontSize: 14,
                  lineHeight: 1,
                  display: 'flex',
                  alignItems: 'center',
                }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M6.25 6.25L17.75 17.75M17.75 6.25L6.25 17.75"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          )}

          {/* Toast notification */}
          {toastMessage && (
            <div
              style={{
                position: 'fixed',
                top: 24,
                left: '50%',
                transform: 'translateX(-50%)',
                background: overlayTheme.surface,
                border: `1px solid ${overlayTheme.border}`,
                borderRadius: 10,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 500,
                fontFamily: UI_FONT_STACK,
                color: overlayTheme.accent,
                zIndex: 2147483647,
                pointerEvents: 'none',
                boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                whiteSpace: 'nowrap',
              }}>
              {toastMessage}
            </div>
          )}
        </div>
      )}
    </>
  );
};

const styles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 999997,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    backdropFilter: 'blur(8px)',
    WebkitBackdropFilter: 'blur(8px)',
  },
  closeButton: {
    position: 'absolute',
    top: '16px',
    right: '16px',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    borderRadius: '12px',
    padding: '0 14px',
    height: '40px',
    gap: '6px',
    fontSize: '18px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 1,
    zIndex: 2,
    transition: 'opacity 150ms ease-out, transform 150ms ease-out',
  },
  screenshotContainer: {
    position: 'relative',
    display: 'inline-block',
    maxWidth: '90vw',
    maxHeight: '85vh',
  },
  screenshot: {
    maxWidth: '90vw',
    maxHeight: '85vh',
    objectFit: 'contain',
    borderRadius: '14px',
    boxShadow: '0 24px 48px rgba(0, 0, 0, 0.5)',
    display: 'block',
    userSelect: 'none',
  },
  pillContainer: {
    position: 'absolute',
    bottom: '80px',
    left: 0,
    right: 0,
    display: 'flex',
    justifyContent: 'center',
    zIndex: 2,
    gap: '8px',
  },
  pill: {
    background: 'rgba(15, 23, 42, 0.8)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    color: '#f1f5f9',
    border: '1px solid rgba(148, 163, 184, 0.15)',
    borderRadius: '12px',
    padding: '10px 22px',
    fontSize: '13px',
    fontWeight: 500,
    fontFamily: 'system-ui, -apple-system, sans-serif',
    cursor: 'pointer',
    transition: 'all 0.2s ease-out',
    letterSpacing: '0.01em',
  },
  hint: {
    position: 'absolute',
    top: '24px',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: '13px',
    fontFamily: UI_FONT_STACK,
    letterSpacing: 'var(--nope-tracking-tight, -0.02em)',
    pointerEvents: 'none',
    zIndex: 2,
  },
};

export default App;
