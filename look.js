// The page's look: light, dark, or as the system is set. The switch has a button for each, with a `data-look` that is empty for
// Auto. The root element's `data-look` is the one that counts, "light" or "dark", on Auto too, and page.css goes by that.
const LOOK = (function () {
  const STORED_AS = 'yabu-look';  // nothing is stored for Auto
  const ATTRIBUTE = 'data-look', BUTTON = `button[${ATTRIBUTE}]`;

  // The look chosen in this browser, or '' for Auto.
  function remembered(window) {
    try {
      const stored = window.localStorage.getItem(STORED_AS);
      if (['light', 'dark'].includes(stored)) return stored;
    } catch { /* nothing is remembered */ }
    return '';
  }

  // Whether the system is set to dark, and what tells of a change. Nothing in a browser that can't say, and Auto is light then.
  const systemOf = window => window.matchMedia?.('(prefers-color-scheme: dark)');

  function put(document, chosen, system) {
    document.documentElement.setAttribute(ATTRIBUTE, chosen || (system?.matches ? 'dark' : 'light'));
  }

  // Gives the page its look. Called in the page's head: any later, the other look could be seen first.
  function recall(document, window) {
    put(document, remembered(window), systemOf(window));
  }

  // Makes the switch work. Called right after it in the page, so that no other button is seen lit first, nor none for long.
  function wire(document, window) {
    const buttons = document.querySelectorAll(BUTTON), system = systemOf(window);
    let chosen = remembered(window);

    function show() {
      put(document, chosen, system);
      for (const button of buttons) button.setAttribute('aria-pressed', button.getAttribute(ATTRIBUTE) === chosen);
    }

    document.addEventListener('click', ({ target }) => {
      const button = target.closest(BUTTON);
      if (!button) return;
      chosen = button.getAttribute(ATTRIBUTE);
      show();
      try {
        if (chosen) window.localStorage.setItem(STORED_AS, chosen);
        else window.localStorage.removeItem(STORED_AS);
      } catch { /* the look isn't remembered */ }
    });
    system?.addEventListener('change', show);
    show();
  }

  return { recall, wire };
})();
if (typeof module !== 'undefined') module.exports = LOOK;
