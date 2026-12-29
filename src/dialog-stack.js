// Depth effect for stacked dialogs: writes onto each one how many dialogs are above it (--sheet-depth).
// It only watches the open / data-closing attributes, so it works however a dialog was opened.

let order = []

const isLive = (el) => el.isConnected && el.open && !el.hasAttribute('data-closing')

// Where the card currently sits, ignoring transforms
function parts(dialog) {
  const scroll = dialog.querySelector('[data-sheet-scroll]')
  const card = scroll?.firstElementChild
  if (!card) return null
  const top = card.offsetTop + (card.offsetParent === scroll ? scroll.offsetTop : 0) - scroll.scrollTop
  return { scroll, card, top, hidden: Math.max(0, scroll.scrollTop - card.offsetTop) }
}

// A taller upper card would still cover the lower one after it moves up, so the upper card may not start
// higher than the lower one did. Done with a margin, so long content still scrolls to the end.
function pushDown(dialog, below) {
  const own = parts(dialog)
  const under = parts(below)
  if (!own || !under) return
  const min = Math.max(0, under.top)
  if (own.top >= min) return
  own.card.style.marginTop = `${min - parseFloat(getComputedStyle(own.scroll).paddingTop) - own.scroll.offsetTop}px`
}

function sync() {
  const live = [...document.querySelectorAll('dialog[data-sheet-dialog][open]')].filter(isLive)
  const next = [...order.filter((el) => live.includes(el)), ...live.filter((el) => !order.includes(el))]

  for (const el of order) {
    if (next.includes(el)) continue
    el.style.removeProperty('--sheet-depth')
    // While closing, keep position, origin and backdrop as they are so nothing jumps
    if (!el.open) {
      el.style.removeProperty('--sheet-origin-y')
      el.removeAttribute('data-stacked')
      parts(el)?.card.style.removeProperty('margin-top')
    }
  }

  next.forEach((el, i) => {
    const depth = next.length - 1 - i
    if (i > 0 && !order.includes(el)) pushDown(el, next[i - 1])
    // Measured once, the first time the dialog gets covered
    if (depth > 0 && !el.style.getPropertyValue('--sheet-origin-y')) {
      el.style.setProperty('--sheet-origin-y', `${parts(el)?.hidden ?? 0}px`)
    }
    el.style.setProperty('--sheet-depth', String(depth))
    el.toggleAttribute('data-stacked', i > 0)
  })
  order = next
}

new MutationObserver(sync).observe(document.documentElement, {
  subtree: true,
  attributes: true,
  attributeFilter: ['open', 'data-closing'],
})
