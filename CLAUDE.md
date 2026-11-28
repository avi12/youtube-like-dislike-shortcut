use Bun.
use the `browser` namespace.  
use early returns whenever it'll make the code more readable. and maintainable.
Use functional programming.  
use wxt for the extension framework.  
use svelte 5 for the content script and popup.  
use @ffmpeg/ffmpeg for the video and audio processing.  
use @webext-core/messageing for message passing.  
use 100% type safety in typescript.  
make the UI as accessible as possible.  
support for chromium browsers (chrome, opera) and firefox mv3 is mandatory.  
don't use abbreviations, use full words for variables and function names. Exception: event handler parameters use `e` instead of `event`.
Use modern browser and CSS features.

use DRY wherever possible while retaining maintainability and prioritizing readability.  
In every message in the UI, don't add full stops.  
Make UI messages informal.  
the code must always be DRY and with separation of concerns.  
use async-await whenever possible.  
If there is a single use function in Svelte, inline it.  
Minimize indentations.  
Don't automatically store stuff in the storage, instead, First, rely on fallback value and only rely on storage if the user has explicitly set it.  
don't use em dash, use regular hyphen.  
After each modification, run `bun run lint` (`avi12-lint`: oxfmt, stylelint, ESLint for Svelte templates, oxlint, tsrs; the shared setup is `avi12/lint-config` v0.11.0, so fix the code, never the rules), `bun run svelte:check` and `bunx fallow audit --base HEAD`. `bun run lint:fix` applies the fixers.
Exemptions live in config with a reason, never as a disable comment: a `house/positional-parameters` override for `scripts/headless-chrome.mjs` (its `send(method, params, sessionId)` mirrors the DevTools Protocol session API) and for `src/entrypoints/auto-like-in-subscription.content.ts` (a `MutationObserver` callback takes `(records, observer)`), and a stylelint override for `CsuiAutoLikePercent.svelte` (its `:host` rules need `!important` to beat the page's own CSS on the host element, and `:host(ytr-percentage-music[...])` names the host's tag).
Let TypeScript infer return types instead of annotating them explicitly.
Extract @attach arrow functions in Svelte templates to named functions in the script block.
Avoid adding `window.` prefixes, unless it will increase the readability, in which case it is allowed.  
don't use `.forEach`, use `for-of` instead.  
if there is a callback arrow function, don't explicitly assign a type to the param.  
avoid using hardcoded strings, use enums instead.  
Avoid using `setTimeout` unless absolutely necessary.  
If you need to use a hardcoded number or a string, first try to use an enum, and if no enum exists, either make the enum if it makes sense, or put in a descriptive variable.  
The dev server is the shared ext-dev-server (`github:avi12/ext-dev-server`, pinned by tag in `package.json`; its own docs are `node_modules/ext-dev-server/README.md` and `CLAUDE.md`). `bun run dev` (Chrome), `dev:edge`, `dev:opera`, `dev:firefox` and `dev:rtl` (Edge in Hebrew) build into `build/<browser>-mv3-development/` and run the extension in a muted clone of the real browser profile under `user-profiles/`; Chromium serves CDP on 9225, Firefox Marionette on 2829. Its settings are in `devserver.toml`. Open tabs are never reloaded: content scripts of both worlds and stylesheets swap into the open frames, the background into its running service worker, and the popup is `hot` (Svelte components swap in place keeping state); the shadow-root Svelte UIs are swapped whole. The page world keeps a ledger (`track-main-world`) so a swap undoes what `ytr-rate-context` hooked, and `ytmusic-command` runs again after a background swap to reconnect its port. Never edit src/ for the dev server; a change to it is made in ext-dev-server and reaches this project by bumping the pin. Each session logs to `.dev-logs/<browser>.log`.
Avoid comments unless absolutely necessary, prefer using descriptive variables and functions.

Variable naming rules:

1. Boolean variables must be prefixed with "is" and be phrased positively (use `isEnabled`/`!isEnabled`, never `isDisabled` or `isNotX`)
2. Element variables must be prefixed with "el"
3. Index variables, unless they come from the YouTube API, must be prefixed with "i". Exception: inside a for loop or higher-order function where it is obvious what the index represents, keep just "i". Otherwise use the full word prefixed with "i" (e.g. `iButton`, `iShortcut`)
4. Don't use abbreviations, use full words (exception: event handler parameters use `e` instead of `event`)
5. Prefer variables not to live on the `window` object. Only attach to `window` when the value genuinely must be shared between scripts
