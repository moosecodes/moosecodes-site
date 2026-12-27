// Applies ?theme=<name> and ?mode=light|dark before first paint, and wires up the
// dev theme switcher if the page has one. Loaded as a blocking same-origin script
// (no inline script, so the CSP stays 'self'). Stores nothing.
(function () {
  var root = document.documentElement;
  var themes = (root.getAttribute('data-themes') || '').split(' ');
  var params = new URLSearchParams(window.location.search);

  var theme = params.get('theme');
  if (theme && themes.indexOf(theme) !== -1) root.setAttribute('data-theme', theme);
  var mode = params.get('mode');
  if (mode === 'light' || mode === 'dark') root.setAttribute('data-mode', mode);

  document.addEventListener('DOMContentLoaded', function () {
    // The terminal theme types the name out one character at a time: tell its CSS how many.
    var name = document.getElementById('hero-name');
    if (name) name.style.setProperty('--chars', String(Array.from(name.textContent.trim()).length));

    var form = document.getElementById('theme-switcher');
    if (!form) return;
    var themeSelect = form.querySelector('select[name="theme"]');
    var modeSelect = form.querySelector('select[name="mode"]');
    var apply = form.querySelector('button');
    if (apply) apply.hidden = true; // changes apply at once with JavaScript on
    themeSelect.value = root.getAttribute('data-theme');
    modeSelect.value = root.getAttribute('data-mode') || 'system';

    form.addEventListener('change', function () {
      var url = new URL(window.location.href);
      root.setAttribute('data-theme', themeSelect.value);
      url.searchParams.set('theme', themeSelect.value);
      if (modeSelect.value === 'system') {
        root.removeAttribute('data-mode');
        url.searchParams.delete('mode');
      } else {
        root.setAttribute('data-mode', modeSelect.value);
        url.searchParams.set('mode', modeSelect.value);
      }
      window.history.replaceState(null, '', url);
    });
  });
})();
