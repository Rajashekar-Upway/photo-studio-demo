/* White (the default) or dark. The button's choice is remembered on this computer.
   Loaded in the <head> so the page never flashes the wrong one. Used by the app and by the mock Backoffice frame. */
"use strict";
(() => {
  const KEY = "upway-theme";
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const ICONS = {
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.500 8.500 0 1 0 20 14.500z"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>',
  };
  let theme = "light";
  function apply() {
    theme = saved() || "light";
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#252525" : "#ffffff";
    const b = document.getElementById("theme");
    if (!b) return;
    const other = theme === "dark" ? "light" : "dark";
    b.innerHTML = ICONS[other];                                  // the button shows where it takes you
    b.title = `Switch to ${other} mode`;
    b.setAttribute("aria-label", b.title);
  }
  apply();
  document.addEventListener("DOMContentLoaded", apply);
  addEventListener("storage", e => { if (e.key === KEY) apply(); });          // the Backoffice frame follows the app
  document.addEventListener("click", e => {
    if (!e.target.closest("#theme")) return;
    try { localStorage.setItem(KEY, theme === "dark" ? "light" : "dark"); } catch { return; }
    apply();
  });

  /* Folder icons look like this computer's: Windows yellow on Windows, Mac blue elsewhere, unless chosen by hand. */
  const FOLDER_KEY = "upway-folders";
  const chosen = () => { try { return localStorage.getItem(FOLDER_KEY); } catch (e) { return null; } };
  const root = document.documentElement;
  root.dataset.folders = chosen() || (/win/i.test(navigator.platform || navigator.userAgent) ? "win" : "mac");
  window.setFolderStyle = k => { root.dataset.folders = k; try { localStorage.setItem(FOLDER_KEY, k); } catch (e) { /* private mode */ } };
})();
