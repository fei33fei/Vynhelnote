import { BrowserWindow } from 'electron'

/**
 * 页面缩放。
 *
 * 键盘和滚轮两条路都在这里收口，缩放落在哪一档是可预期的：
 * 走 Chrome 那一套档位（100% → 110% → 125% → 150% …），
 * 每一步写绝对值，不做相对加减 —— 来回按几次之后不会和实际比例对不上。
 *
 * 键盘走主进程的 'before-input-event'：
 *  - preventDefault() 之后页面收不到这个键（否则正文里会敲进一个 "="）；
 *  - 同一个 preventDefault() 也拦掉 Electron 应用菜单自带的缩放快捷键，
 *    一次按键只会缩一档（Electron 文档里明确写了这一点）。
 */

/** 缩放档位（比例，1 = 100%）。 */
const LADDER = [
  0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0, 4.0, 5.0,
]

/** 100% 所在的下标。 */
const DEFAULT_INDEX = LADDER.indexOf(1.0)

/** 放大：主键盘的 =（不按 Shift）/ +（按了 Shift），小键盘加号也是 +。 */
const ZOOM_IN_KEYS = new Set(['=', '+'])

/** 缩小：-（不按 Shift）/ _（按了 Shift）。 */
const ZOOM_OUT_KEYS = new Set(['-', '_'])

/** 回到 100%。 */
const ZOOM_RESET_KEYS = new Set(['0'])

/** 找出离当前缩放比例最近的档位。 */
function nearestIndex(factor: number): number {
  let best = DEFAULT_INDEX
  let bestDiff = Number.POSITIVE_INFINITY
  LADDER.forEach((f, i) => {
    const diff = Math.abs(f - factor)
    if (diff < bestDiff) {
      bestDiff = diff
      best = i
    }
  })
  return best
}

/** 当前所在档位的下标（按实际比例反推，避免和别的路径打架后错位）。 */
function currentIndex(win: BrowserWindow): number {
  try {
    return nearestIndex(win.webContents.getZoomFactor())
  } catch {
    return DEFAULT_INDEX
  }
}

/** 写到指定档位。 */
function applyIndex(win: BrowserWindow, index: number): void {
  const clamped = Math.min(LADDER.length - 1, Math.max(0, index))
  win.webContents.setZoomFactor(LADDER[clamped])
}

/** 放大一档。 */
export function zoomIn(win: BrowserWindow): void {
  applyIndex(win, currentIndex(win) + 1)
}

/** 缩小一档。 */
export function zoomOut(win: BrowserWindow): void {
  applyIndex(win, currentIndex(win) - 1)
}

/** 回到 100%。 */
export function zoomReset(win: BrowserWindow): void {
  applyIndex(win, DEFAULT_INDEX)
}

/** 按方向走一档：1 = 放大，-1 = 缩小。 */
export function zoomStep(win: BrowserWindow, direction: 1 | -1): void {
  if (direction > 0) zoomIn(win)
  else zoomOut(win)
}

/**
 * 把这个窗口的缩放快捷键接管过来。
 *
 * 走 'before-input-event'（主进程能拦到页面之前的按键）：
 * preventDefault 同时挡住两件事 ——
 *  1. 页面收到 Ctrl+= / Ctrl+-（否则会往正文里敲进一个 "="）；
 *  2. Electron 默认应用菜单的 zoom 角色（它自带 Ctrl+Plus / Ctrl+- / Ctrl+0）。
 * 第 2 点很关键：不挡掉的话，一次按键会被菜单和这里各缩一次。
 */
export function attachZoomShortcuts(win: BrowserWindow): void {
  win.webContents.on('before-input-event', (event, input) => {
    // 按下和松开都收，这里只处理「按下」；字符事件（char）不算。
    if (input.type === 'keyUp' || input.type === 'char') return
    if (!input.control && !input.meta) return
    // Alt 一律放过：有些键盘布局的 AltGr 会带出 Ctrl+Alt，别把它当缩放。
    if (input.alt) return
    const key = input.key
    if (ZOOM_IN_KEYS.has(key)) {
      event.preventDefault()
      zoomIn(win)
      return
    }
    if (ZOOM_OUT_KEYS.has(key)) {
      event.preventDefault()
      zoomOut(win)
      return
    }
    if (ZOOM_RESET_KEYS.has(key)) {
      event.preventDefault()
      zoomReset(win)
    }
  })
}
