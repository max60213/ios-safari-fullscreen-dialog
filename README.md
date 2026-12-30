# ios-safari-fullscreen-dialog

English | [繁體中文](README.zh-TW.md)

A full-screen dialog whose backdrop and content reach behind the iOS Safari status bar and address bar. It stacks: dialogs can open other dialogs, with a depth effect and enter and exit transitions. No dependencies. Plain JavaScript and CSS, with optional Astro wrappers.

**[Live demo](https://max60213.github.io/ios-safari-fullscreen-dialog/)** (open it on an iPhone)

https://github.com/user-attachments/assets/e60a225e-ce44-40f2-af9b-6d84e168b833

<img src="docs/dialog.png" alt="A long form" width="260"> <img src="docs/stacked.png" alt="Three stacked dialogs" width="260">

## The problem

On iOS 26 and later, the Safari bars are translucent and the page shows through them. A `position: fixed` overlay or a `showModal()` dialog does not: Safari clips it at the bars, which leaves solid bands above and below, and long content is cut off.

## The approach

Content in the normal document flow is painted behind the bars. So on iOS, while a dialog is open:

1. The page is frozen as a box of `100lvh + 240px` with `overflow: clip`, and its content is offset so that the user sees the same spot.
2. The window is scrolled to `120px`, which leaves page content above and below the visible screen.
3. The dialog is a non-modal `<dialog>` (`show()`), `position: absolute` in that box, with its own scroller and `overscroll-behavior: contain`.
4. Sticky and fixed elements are converted for the duration, and restored on close.

Other browsers get the native `showModal()`.

## Try it

Serve the folder and open `index.html`:

```bash
python3 -m http.server 8000
```

`?mode=sheet` forces the iOS behaviour in a desktop browser, for debugging.

## Usage

```html
<link rel="stylesheet" href="src/sheet-dialog.css">

<div class="sheet-root" data-sheet-root>
  <div class="sheet-root__bg" data-sheet-bg>
    <div class="sheet-root__page" data-sheet-page>
      <!-- your whole page -->
      <button type="button" data-dialog-open="example">Open</button>
    </div>
  </div>
</div>

<dialog id="example" class="sheet-dialog" aria-label="Example" tabindex="-1" autofocus data-sheet-dialog>
  <div class="sheet-dialog__scroll" data-sheet-scroll>
    <div class="sheet-dialog__card">
      <button type="button" class="sheet-dialog__close" data-dialog-close aria-label="Close">✕</button>
      ...
    </div>
  </div>
</dialog>

<script type="module" src="src/sheet-dialog.js"></script>
```

- Close with `data-dialog-close`, a backdrop tap, Esc, or `<form method="dialog">`.
- Open another `data-sheet-dialog` from inside a dialog to stack them. Covered cards move up and shrink; upper layers add only a light extra dim.
- Opening slides the card up and fades the backdrop in; closing reverses it, and the page and focus are restored afterwards. With `prefers-reduced-motion`, there is no animation.
- From code: `openSheetDialog(idOrElement)` and `closeSheetDialog(element?)`. Do not call `showModal()` yourself.
- Theming: `--sheet-backdrop`, `--sheet-tint`, `--sheet-page-bg`, `--sheet-card-bg`, `--sheet-card-color`, `--sheet-width`, `--sheet-backdrop-stacked`, `--sheet-max-shift`, `--sheet-duration`, `--sheet-ease`.
- Add `data-sheet-header` to a sticky header at the top of the page to extend its background 200px upwards, off screen, so nothing shows through behind the status bar. Adjust with `--sheet-header-bg` and `--sheet-header-extend`.

### Astro

Wrap your layout content in `astro/SheetRoot.astro`, then use `astro/SheetDialog.astro` (`id`, `label`, `class`, `mode`). Keep the `astro/` and `src/` folders side by side.

## Things to know

- On iOS Safari, a background on an in-page `<dialog>` is painted twice (50% black looks like 75%), so the dim is painted by `::before`.
- On iOS the dialog element is moved under the root when it opens. Styles that depend on its original ancestors stop applying.
- A sticky header at the top is swapped for a copy for 150 ms on open, because Safari otherwise keeps tinting the status bar with it.
- At the very top of a page, a fast first swipe can move the whole page before it glides back.
- Right after a second dialog opens, the first swipe may do nothing.
- Rotating the device with a dialog open can shift the background position.

## Tested

- A real iPhone 16 Pro, iOS 27.4 beta.
- iPhone 17 simulator, iOS 27.0: opening from the top and mid-page, scrolling a long form, three stacked dialogs, the transitions, closing; landscape and rotating with a dialog open.
- Desktop Chromium: native mode, and forced sheet mode.

**Not tested:** the on-screen keyboard, VoiceOver, landscape on a real device since the last fix, Android, and the Astro wrappers in this exact repository layout.

## License

[MIT](LICENSE)
