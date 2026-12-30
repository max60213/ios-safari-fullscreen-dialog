# ios-safari-fullscreen-dialog

[English](README.md) | 繁體中文

讓全螢幕彈窗的遮罩和內容延伸到 iOS Safari 狀態列與網址列後面。支援多層彈窗、景深效果與進出場動畫。沒有相依套件，純 JavaScript 與 CSS，另附 Astro 元件。

**[線上範例](https://max60213.github.io/ios-safari-fullscreen-dialog/)**（請用 iPhone 開啟）

https://github.com/user-attachments/assets/e60a225e-ce44-40f2-af9b-6d84e168b833

<img src="docs/dialog.png" alt="長表單" width="260"> <img src="docs/stacked.png" alt="三層彈窗" width="260">

## 問題

iOS 26 之後，Safari 的工具列是半透明的，看得到後面的網頁。但 `position: fixed` 的遮罩或 `showModal()` 彈窗不行：Safari 會在工具列處裁掉它，上下各留一條色塊，長內容也會被切掉。

## 做法

一般文件流裡的內容，才會畫到工具列後面。所以在 iOS 上開啟彈窗期間：

1. 原頁面固定成高 `100lvh + 240px`、`overflow: clip` 的盒子，內容位移到使用者原本看到的位置。
2. 視窗捲到 `120px`，讓可見畫面的上下都還有頁面內容。
3. 彈窗用非 modal 的 `<dialog>`（`show()`），在盒子裡 `position: absolute`，自己捲動，並設定 `overscroll-behavior: contain`。
4. sticky、fixed 元素在開啟期間暫時改寫，關閉後還原。

其他瀏覽器使用原生 `showModal()`。

## 試用

用任一靜態伺服器開啟 `index.html`：

```bash
python3 -m http.server 8000
```

網址加 `?mode=sheet` 可在桌機瀏覽器強制走 iOS 版，方便除錯。

## 用法

HTML 結構與範例見 [README.md 的 Usage](README.md#usage)，重點如下：

- 整頁內容用三層 `data-sheet-root`、`data-sheet-bg`、`data-sheet-page` 包起來。
- 彈窗是帶 `data-sheet-dialog` 的 `<dialog>`，裡面有 `data-sheet-scroll` 捲動容器。
- 用 `data-dialog-open="<id>"` 開啟；用 `data-dialog-close`、點遮罩、Esc 或 `<form method="dialog">` 關閉。
- 彈窗裡可以再開另一個彈窗。下層卡片會上移、縮小；上面幾層的遮罩只淡淡再暗一點。
- 開啟時卡片上滑、遮罩淡入；關閉時反向播放，播完才還原頁面與焦點。系統開啟「減少動態效果」時不播動畫。
- 程式呼叫用 `openSheetDialog()`、`closeSheetDialog()`，不要自己呼叫 `showModal()`。
- 樣式變數：`--sheet-backdrop`、`--sheet-tint`、`--sheet-page-bg`、`--sheet-card-bg`、`--sheet-card-color`、`--sheet-width`、`--sheet-backdrop-stacked`、`--sheet-max-shift`、`--sheet-duration`、`--sheet-ease`。
- 在頁面頂端的黏頂導覽列加 `data-sheet-header`，它的底色會往上多延伸 200px（畫面外），狀態列後面不會透出內容。可用 `--sheet-header-bg`、`--sheet-header-extend` 調整。

Astro：版型內容用 `astro/SheetRoot.astro` 包住，彈窗用 `astro/SheetDialog.astro`（`id`、`label`、`class`、`mode`）。`astro/` 與 `src/` 要放在同一層。

## 注意事項

- iOS Safari 會把頁面內 `<dialog>` 自己的底色畫兩次（50% 黑看起來像 75%），所以遮罩畫在 `::before` 上。
- iOS 上彈窗開啟時會被搬到 root 底下，依賴原本祖先元素的樣式會失效。
- 黏在頂端的導覽列開啟時會用複製品頂替 150 毫秒，否則 Safari 會繼續用它的顏色塗狀態列。
- 在頁面最頂端打開後立刻快滑，可能先推動整頁再滑回來。
- 第二層彈窗剛打開就滑，第一下可能沒反應。
- 彈窗開著時轉向，背景位置可能跑掉。

## 驗證範圍

- iPhone 16 Pro 實機，iOS 27.4 Beta。
- iPhone 17 模擬器（iOS 27.0）：頂端與中段開啟、長表單捲動、三層彈窗、進出場動畫、關閉；橫向與開著彈窗時轉向。
- 桌機 Chromium：原生模式與強制 iOS 模式。

**未驗證：** 螢幕鍵盤、VoiceOver、最新修正後的實機橫向、Android，以及這個目錄結構下的 Astro 元件。

## 授權

[MIT](LICENSE)
