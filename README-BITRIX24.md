# Clockify + Bitrix24 personal integration

This fork adds a personal Bitrix24 integration for `https://b24-0411og.bitrix24.ru`.

## Install dependencies and build

```bash
npm install
npm run test:bitrix24
npm run compile.dev.chrome.nowatch
```

The requested watch build is also available:

```bash
npm run compile.dev.chrome
```

`compile.dev.chrome` keeps webpack running in watch mode. Use `compile.dev.chrome.nowatch` when you need a one-shot build.

## Load in Yandex Browser

1. Open `browser://extensions` in Yandex Browser.
2. Enable developer mode.
3. Click "Load unpacked extension".
4. Select the `chrome.dev/` folder from this repository.
5. Sign in to Clockify in the extension if needed.
6. Open a task at `https://b24-0411og.bitrix24.ru`.

## Manual test checklist

- Task in a Bitrix24 group whose name exactly matches one Clockify Project.
- Personal task without a Bitrix24 project/group.
- Start timer from the Bitrix24 task card.
- Start a timer on another Bitrix24 task and verify the previous Clockify timer stops automatically.
- Stop the active timer from the Bitrix24 task card.
- Verify the Clockify total time is shown in the Bitrix24 task card.
- Navigate between Bitrix24 tasks without a full page reload and verify the button is not duplicated.
- Refresh the page and verify the widget appears again.
- Check Bitrix24 light and dark themes.

## Debugging

Set this in the Bitrix24 page console to enable DOM diagnostics without logging task titles, URLs, tokens, or API keys:

```js
localStorage.clockifyBitrixDebug = "true";
```
