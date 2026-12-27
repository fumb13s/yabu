// The page's look: light, dark, or as the system is set. The root element has `data-look="light"` or "dark", which page.css goes
// by, or nothing for Auto. The switch has a button for each, with a `data-look` of its own, which is empty for Auto.
const LOOK = (function () {
  const STORED_AS = 'yabu-look';  // nothing is stored for Auto
  const ATTRIBUTE = 'data-look', BUTTON = `button[${ATTRIBUTE}]`;

  // Gives the page the look remembered. Called in the page's head: any later, the other look could be seen first.
  function recall(document, window) {
    let stored = null;
    try {
      stored = window.localStorage.getItem(STORED_AS);
    } catch { /* nothing is remembered */ }
    if (['light', 'dark'].includes(stored)) document.documentElement.setAttribute(ATTRIBUTE, stored);
  }

  // Makes the switch work. Called right after it in the page, so that no other button is seen lit first, nor none for long.
  function wire(document, window) {
    const root = document.documentElement, buttons = document.querySelectorAll(BUTTON);

    function show() {
      const look = root.getAttribute(ATTRIBUTE) ?? '';
      for (const button of buttons) button.setAttribute('aria-pressed', button.getAttribute(ATTRIBUTE) === look);
    }

    document.addEventListener('click', ({ target }) => {
      const look = target.closest(BUTTON)?.getAttribute(ATTRIBUTE);
      if (look === undefined) return;
      if (look) root.setAttribute(ATTRIBUTE, look);
      else root.removeAttribute(ATTRIBUTE);
      show();
      try {
        if (look) window.localStorage.setItem(STORED_AS, look);
        else window.localStorage.removeItem(STORED_AS);
      } catch { /* the look isn't remembered */ }
    });
    show();
  }

  return { recall, wire };
})();
if (typeof module !== 'undefined') module.exports = LOOK;
