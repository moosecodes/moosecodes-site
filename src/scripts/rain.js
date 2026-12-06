// Falling-characters effect behind the hero, for themes that set `--rain: on`
// (terminal). Purely decorative: the canvas is aria-hidden and ignores the pointer.
//
// It stays off when the visitor prefers reduced motion, starts only after the page
// has loaded and the browser is idle, draws at about 20 frames a second, and pauses
// while the hero is off screen or the tab is hidden. It follows theme and mode
// changes, and stores nothing.
(function () {
  var canvas = document.getElementById('rain');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var darkScheme = window.matchMedia('(prefers-color-scheme: dark)');

  // Half-width katakana, digits and a few symbols.
  var GLYPHS = 'ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ0123456789:.=*+-<>¦|';
  var FONT_SIZE = 16; // CSS pixels
  var FRAME_MS = 50;

  var drops = [];
  var color = '';
  var running = false;
  var visible = true;
  var raf = 0;
  var last = 0;
  var width = 0;
  var height = 0;

  function enabled() {
    return getComputedStyle(root).getPropertyValue('--rain').trim() === 'on' && !reduceMotion.matches;
  }

  function readColor() {
    // The canvas's CSS color is the theme's --rain-color; computed style resolves light-dark().
    color = getComputedStyle(canvas).color;
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.font = FONT_SIZE + 'px ' + getComputedStyle(canvas).fontFamily;
    ctx.textBaseline = 'top';
    var columns = Math.ceil(width / FONT_SIZE);
    var rows = Math.ceil(height / FONT_SIZE);
    var next = [];
    for (var i = 0; i < columns; i++) {
      // Keep existing columns where they were; scatter new ones above the top.
      next.push(i < drops.length ? drops[i] : -Math.floor(Math.random() * rows * 1.5));
    }
    drops = next;
  }

  function frame(time) {
    raf = window.requestAnimationFrame(frame);
    if (time - last < FRAME_MS) return;
    last = time;

    // Fade what is already drawn towards transparent, leaving trails.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.09)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = color;

    var rows = height / FONT_SIZE;
    for (var i = 0; i < drops.length; i++) {
      var y = drops[i];
      if (y >= 0) {
        ctx.fillText(GLYPHS.charAt(Math.floor(Math.random() * GLYPHS.length)), i * FONT_SIZE, y * FONT_SIZE);
      }
      if (y > rows && Math.random() > 0.975) drops[i] = -Math.floor(Math.random() * 20);
      else drops[i] = y + 1;
    }
  }

  function start() {
    if (running || !visible || document.hidden) return;
    running = true;
    canvas.hidden = false;
    readColor();
    resize();
    raf = window.requestAnimationFrame(frame);
  }

  function stop(clear) {
    if (running) window.cancelAnimationFrame(raf);
    running = false;
    if (clear) {
      ctx.clearRect(0, 0, width, height);
      canvas.hidden = true;
      drops = [];
    }
  }

  function update() {
    if (enabled()) {
      if (running) readColor();
      else start();
    } else {
      stop(true);
    }
  }

  function init() {
    new MutationObserver(update).observe(root, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-mode'],
    });
    reduceMotion.addEventListener('change', update);
    darkScheme.addEventListener('change', update);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(false);
      else if (enabled()) start();
    });
    window.addEventListener('resize', function () {
      if (running) resize();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (!visible) stop(false);
        else if (enabled()) start();
      }).observe(canvas.parentElement);
    }
    update();
  }

  function later() {
    if ('requestIdleCallback' in window) window.requestIdleCallback(init, { timeout: 2000 });
    else window.setTimeout(init, 500);
  }

  if (document.readyState === 'complete') later();
  else window.addEventListener('load', later);
})();
