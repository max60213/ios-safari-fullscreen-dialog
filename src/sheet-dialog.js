// Full-screen dialogs that are not clipped by the iOS Safari toolbars.
//
// iOS: the page is frozen as "one viewport plus 120px above and below", and the dialog is a
// non-modal <dialog> in the document flow that scrolls on its own.
// Everywhere else: the native showModal().
//
// Importing this module once is enough; all listeners are delegated to document/window.

const EXTRA = 120 // how far the frozen page extends past each edge of the screen

const stack = [] // { dialog, opener, native }
let savedY = 0
let timer = 0
let blinkTimer = 0
let touching = false
let byKeyboard = false
let undo = []

const top = () => stack[stack.length - 1]
const sheetActive = () => stack.length > 0 && !stack[0].native
const scroller = (dialog) => dialog.querySelector('[data-sheet-scroll]')
const sheetRoot = () => document.querySelector('[data-sheet-root]')

function wantsSheet(dialog) {
  const mode = dialog.dataset.sheetMode
  if (mode === 'modal') return false
  if (mode !== 'sheet' && !CSS.supports('-webkit-touch-callout', 'none')) return false
  if (sheetRoot()) return true
  console.warn('[sheet-dialog] no [data-sheet-root] found, falling back to showModal()')
  return false
}

// Returning focus. Safari draws a focus ring on programmatically focused buttons, so only keyboard
// users are sent back to the button; pointer users stay on the parent dialog.
function giveBack(opener, parent) {
  if (byKeyboard) {
    if (opener?.isConnected) opener.focus({ preventScroll: true })
    return
  }
  document.activeElement?.blur()
  parent?.focus({ preventScroll: true })
}

// Remember where sticky/fixed elements (headers, sidebars) are before the page is frozen
function findPinned(page) {
  const found = []
  for (const el of page.querySelectorAll('*')) {
    const { position } = getComputedStyle(el)
    if (position !== 'fixed' && position !== 'sticky') continue
    if (el.closest('dialog') || !el.getClientRects().length) continue
    found.push({ el, rect: el.getBoundingClientRect(), fixed: position === 'fixed', style: el.getAttribute('style') })
  }
  return found
}

// Make them move with the background, at the spot where the user last saw them
function pin({ el, rect, fixed, style }) {
  const set = (name, value) => el.style.setProperty(name, value, 'important')
  set('transition', 'none')
  set('position', fixed ? 'absolute' : 'relative')
  for (const side of ['top', 'left']) set(side, '0px')
  for (const side of ['right', 'bottom']) set(side, 'auto')
  if (fixed) {
    set('margin', '0')
    set('box-sizing', 'border-box')
    set('width', `${rect.width}px`)
    set('height', `${rect.height}px`)
  }
  const now = el.getBoundingClientRect()
  set('top', `${rect.top - now.top}px`)
  set('left', `${rect.left - now.left}px`)
  undo.push(() => (style === null ? el.removeAttribute('style') : el.setAttribute('style', style)))
}

// Safari keeps painting the status bar with the colour of a sticky header, even after the header is
// no longer sticky. Hiding it for a moment makes Safari sample again; a copy stands in meanwhile,
// so nothing visibly blinks.
function dropStatusBarTint(pinned) {
  const atTop = pinned.filter(({ rect }) => rect.top <= 1 && rect.bottom > 0 && rect.width >= innerWidth * 0.9)
  const restores = atTop.map(({ el }) => {
    const copy = el.cloneNode(true)
    for (const node of [copy, ...copy.querySelectorAll('[id]')]) node.removeAttribute('id')
    copy.setAttribute('aria-hidden', 'true')
    el.after(copy)
    const { display } = el.style
    el.style.setProperty('display', 'none', 'important')
    return () => {
      el.style.display = display
      copy.remove()
    }
  })
  const restore = () => restores.splice(0).forEach((fn) => fn())
  undo.push(restore)
  blinkTimer = setTimeout(restore, 150)
}

// Freeze the page. The returned function must be called after the dialog is shown.
function lockPage(root) {
  savedY = scrollY
  const pinned = findPinned(root.querySelector('[data-sheet-page]'))
  root.style.setProperty('--sheet-top', `${EXTRA - savedY}px`)
  document.documentElement.classList.add('sheet-open')

  // Hide and disable everything outside the root (floating buttons and so on)
  for (const el of document.body.children) {
    if (el === root || !(el instanceof HTMLElement) || el.matches('[data-sheet-dialog]') || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) continue
    const { inert } = el
    const { visibility } = el.style
    el.inert = true
    el.style.visibility = 'hidden'
    undo.push(() => {
      el.inert = inert
      el.style.visibility = visibility
    })
  }
  const bg = root.querySelector('[data-sheet-bg]')
  bg.inert = true
  undo.push(() => (bg.inert = false))

  return () => {
    scrollTo({ top: EXTRA, behavior: 'instant' })
    pinned.forEach(pin)
    dropStatusBarTint(pinned)
  }
}

function unlockPage() {
  clearTimeout(timer)
  clearTimeout(blinkTimer)
  document.documentElement.classList.remove('sheet-open')
  undo.reverse().forEach((fn) => fn())
  undo = []
  scrollTo({ top: savedY, behavior: 'instant' })
}

export function openSheetDialog(target, opener = null) {
  const dialog = typeof target === 'string' ? document.getElementById(target) : target
  if (!dialog || dialog.open) return

  if (stack.some((layer) => layer.dialog.hasAttribute('data-closing'))) return

  const parent = top()
  // A dialog opened on top of an in-page dialog has to be in-page too
  const native = parent ? parent.native : !wantsSheet(dialog)
  stack.push({ dialog, opener, native })
  dialog.addEventListener('close', () => !dialog.open && closeSheetDialog(dialog, false), { once: true })

  if (native) {
    dialog.showModal()
    restack()
    return
  }

  const root = sheetRoot()
  let afterShow
  if (parent) {
    // inert does not stop touch scrolling on iOS, so lock the dialog underneath as well
    parent.dialog.inert = true
    scroller(parent.dialog).style.overflowY = 'hidden'
  } else {
    afterShow = lockPage(root)
  }

  // The dialog must live outside the frozen page
  if (dialog.parentElement !== root) root.append(dialog)
  dialog.dataset.sheet = parent ? 'nested' : ''
  dialog.style.zIndex = String(10000 + stack.length)
  dialog.setAttribute('aria-modal', 'true')
  dialog.show()
  restack()
  dialog.focus({ preventScroll: true })
  scroller(dialog).scrollTop = 0
  afterShow?.()
}

// Tells every open dialog how many are above it, for the depth effect
function restack() {
  const live = stack.filter((layer) => !layer.dialog.hasAttribute('data-closing'))
  live.forEach(({ dialog }, i) => {
    const depth = live.length - 1 - i
    const card = scroller(dialog).firstElementChild
    // Scale around the part of the card that is on screen, measured once when it first gets covered
    if (depth && !dialog.style.getPropertyValue('--sheet-origin-y')) {
      const hidden = Math.max(0, scroller(dialog).scrollTop - card.offsetTop)
      dialog.style.setProperty('--sheet-origin-y', `${hidden}px`)
    }
    dialog.style.setProperty('--sheet-depth', depth)
    dialog.toggleAttribute('data-stacked', i > 0)
  })
}

// Without an argument, closes the topmost dialog. Form contents are kept.
// The exit animation runs first; page and focus are restored after it.
export function closeSheetDialog(target = top()?.dialog, animate = true) {
  const index = stack.findIndex((layer) => layer.dialog === target)
  if (index < 0) return
  if (!animate) return remove(target)
  if (target.hasAttribute('data-closing')) return

  const leaving = stack.slice(index).map((layer) => layer.dialog)
  leaving.forEach((dialog) => dialog.setAttribute('data-closing', ''))
  restack()
  const running = leaving.flatMap((dialog) => dialog.getAnimations({ subtree: true }))
  if (!running.length) return remove(target)
  // With a time limit: animations do not advance in a background tab
  Promise.race([
    Promise.allSettled(running.map((animation) => animation.finished)),
    new Promise((resolve) => setTimeout(resolve, 600)),
  ]).then(() => remove(target))
}

function remove(target) {
  const index = stack.findIndex((layer) => layer.dialog === target)
  if (index < 0) return
  while (stack.length > index) {
    const { dialog, opener, native } = stack.pop()
    if (dialog.open) dialog.close()
    for (const name of ['data-closing', 'data-stacked']) dialog.removeAttribute(name)
    for (const name of ['--sheet-depth', '--sheet-origin-y']) dialog.style.removeProperty(name)
    if (!native) {
      delete dialog.dataset.sheet
      dialog.style.zIndex = ''
      const parent = top()
      if (parent) {
        parent.dialog.inert = false
        scroller(parent.dialog).style.overflowY = ''
      } else {
        unlockPage()
      }
    }
    giveBack(opener, top()?.dialog)
  }
  restack()
}

// The document should rest at EXTRA. If Safari hands a gesture to the page, glide back afterwards.
function settle() {
  clearTimeout(timer)
  if (!sheetActive()) return
  timer = setTimeout(() => {
    if (!sheetActive() || touching || document.activeElement?.matches('input, textarea, select')) return
    const off = scrollY - EXTRA
    if (!off) return
    scrollTo({ top: EXTRA, behavior: 'instant' })
    sheetRoot()?.animate([{ transform: `translateY(${-off}px)` }, { transform: 'none' }], {
      duration: 360,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    })
  }, 120)
}

let downOnDim = null
const isDim = (el) => el instanceof HTMLElement && (el.hasAttribute('data-sheet-scroll') || el.hasAttribute('data-sheet-dialog'))

document.addEventListener('keydown', () => (byKeyboard = true), true)
document.addEventListener(
  'pointerdown',
  (e) => {
    byKeyboard = false
    downOnDim = isDim(e.target) ? e.target : null
  },
  true,
)

document.addEventListener(
  'click',
  (e) => {
    const opener = e.target.closest('[data-dialog-open]')
    if (opener) {
      const dialog = document.getElementById(opener.dataset.dialogOpen)
      if (dialog?.hasAttribute('data-sheet-dialog')) {
        e.preventDefault()
        openSheetDialog(dialog, opener)
      }
      return
    }
    const dialog = e.target.closest('[data-sheet-dialog]')
    if (!dialog) return
    // A backdrop click has to start and end on the backdrop
    if (e.target.closest('[data-dialog-close]') || (isDim(e.target) && downOnDim === e.target)) closeSheetDialog(dialog)
  },
  true,
)

document.addEventListener('submit', (e) => {
  const dialog = e.target.closest('[data-sheet-dialog]')
  if (dialog && e.target.method === 'dialog') {
    e.preventDefault()
    closeSheetDialog(dialog)
  }
})

// Esc on a native modal closes at once; take it over so the exit animation can run
document.addEventListener(
  'cancel',
  (e) => {
    if (!stack.some((layer) => layer.dialog === e.target)) return
    e.preventDefault()
    closeSheetDialog(e.target)
  },
  true,
)

// showModal() handles Esc by itself; in-page dialogs need this
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.isComposing || !sheetActive() || document.querySelector('dialog:modal')) return
  e.preventDefault()
  closeSheetDialog()
})

addEventListener('scroll', settle, { passive: true })
addEventListener(
  'touchstart',
  () => {
    touching = true
    clearTimeout(timer)
  },
  { passive: true },
)
for (const type of ['touchend', 'touchcancel']) {
  addEventListener(
    type,
    () => {
      touching = false
      settle()
    },
    { passive: true },
  )
}
document.addEventListener('focusout', settle)

// Astro view transitions: restore the page before it is swapped out
document.addEventListener('astro:before-swap', () => stack[0] && closeSheetDialog(stack[0].dialog, false))
