// Decoration only: if this file doesn't load, the page still shows everything.
(function () {
  var SVG = 'http://www.w3.org/2000/svg';
  var motionOK = !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
                 'IntersectionObserver' in window;

  if (motionOK) document.documentElement.classList.add('js');

  /* ------------------------------------------------------------
     The loopy timeline line
     A smooth line runs down the left of the timeline with a dot at
     each year, and curls into a little loop between years.
     ------------------------------------------------------------ */
  var timeline = document.querySelector('.timeline');
  var line = null;

  function el(name, attrs) {
    var node = document.createElementNS(SVG, name);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }

  // Turn a list of points into one smooth curve. Each point carries the
  // direction the line is travelling there (default: straight down), and each
  // piece of curve leaves and arrives in exactly that direction, so the joins
  // between waves and loops never form a corner.
  function smooth(pts, from, to) {
    var d = '';
    function dir(p) {
      if (p.length < 4) return [0, 1];
      var len = Math.hypot(p[2], p[3]) || 1;
      return [p[2] / len, p[3] / len];
    }
    for (var i = from; i < to; i++) {
      var p1 = pts[i], p2 = pts[i + 1];
      var t1 = dir(p1), t2 = dir(p2);
      var L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      var k = L < 30 ? L / 3 : L * 0.4;    // tight inside loops, a little looser on long sweeps
      var c1x = p1[0] + t1[0] * k, c1y = p1[1] + t1[1] * k;
      var c2x = p2[0] - t2[0] * k, c2y = p2[1] - t2[1] * k;
      d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' +
           c2y.toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }

  function buildLine() {
    if (!timeline) return;
    if (line) line.svg.remove();

    var items = timeline.querySelectorAll(':scope > li');
    if (!items.length) return;

    // The line lives in the timeline's left margin, never behind the text.
    // Layout positions (offsetTop), so the slide-in animation doesn't throw them off.
    var margin = parseFloat(getComputedStyle(timeline).paddingLeft) || 0;
    var wide = margin > 90;
    var minX = 6, maxX = margin - 20;
    var X = maxX - 8;                 // dots sit near the inner edge, level with each year
    var anchors = [];
    items.forEach(function (li) {
      var year = li.querySelector('.timeline__year');
      var lh = parseFloat(getComputedStyle(year).lineHeight) || year.offsetHeight;
      anchors.push(li.offsetTop + year.offsetTop + lh / 2);
    });

    // "Random" but the same on every visit, so the drawing never jumps around.
    var seed = 7;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    function between(a, b) { return a + (b - a) * rand(); }

    // A smooth, round loop like a single hand-drawn stroke (a stretched cycloid,
    // the path a point on a rolling wheel traces). It comes in from one side,
    // curls all the way round in a clean circle, and carries on down.
    // dir = 1 curls to the right, -1 to the left. r = how big the circle is.
    function loop(cx, cy, r, dir) {
      var a = r / 4.2;                     // how far it travels down per turn (smaller = rounder)
      var out = [];
      for (var k = 0; k <= 36; k++) {
        var t = -Math.PI + (2 * Math.PI * k) / 36;
        out.push([
          cx + dir * r * Math.cos(t), cy + a * t - r * Math.sin(t),
          -dir * r * Math.sin(t), a - r * Math.cos(t)       // direction of travel here
        ]);
      }
      return out;
    }

    // Decide up front which gaps get a loop: two or three, never two in a row.
    var gaps = anchors.length - 1;
    var loopAt = {};
    var wanted = Math.min(gaps, gaps >= 4 ? 2 + (rand() < 0.4 ? 1 : 0) : 1);
    var minGap = wide ? 190 : 150;          // a loop needs room; skip short gaps
    for (var tries = 0, placed = 0; placed < wanted && tries < 80; tries++) {
      var g = Math.floor(rand() * gaps);
      if (anchors[g + 1] - anchors[g] < minGap) continue;
      if (loopAt[g] || loopAt[g - 1] || loopAt[g + 1]) continue;
      loopAt[g] = true; placed++;
    }

    var span = maxX - minX;
    var pts = [[minX + span * between(0.15, 0.4), anchors[0] - 90]];
    var anchorIndex = [];
    var loopDir = 1;                       // first loop curls right
    anchors.forEach(function (ay, i) {
      anchorIndex.push(pts.length);
      pts.push([X, ay]);
      if (i === anchors.length - 1) return;

      var gap = anchors[i + 1] - ay;
      if (loopAt[i]) {
        var r = wide ? Math.min(between(44, 54), gap * 0.24) : between(14, 17);
        // The line enters and leaves on one side and the circle swings out to the other:
        // a right-curling loop enters on the left, a left-curling one on the right.
        var cx = loopDir > 0 ? minX + r + between(2, 10) : maxX - r - between(2, 10);
        pts = pts.concat(loop(cx, ay + gap * between(0.46, 0.56), r, loopDir));
        loopDir = -loopDir;                // next loop curls the other way
      } else {
        // A single lazy sweep out towards the far edge and back.
        pts.push([minX + span * between(0.0, 0.3), ay + gap * between(0.4, 0.6)]);
      }
    });
    var last = anchors[anchors.length - 1];
    pts.push([minX + span * between(0.1, 0.4), last + 80]);

    var svg = el('svg', { 'class': 'timeline__line', 'aria-hidden': 'true', focusable: 'false' });
    var d = 'M' + pts[0][0] + ',' + pts[0][1] + smooth(pts, 0, pts.length - 1);
    var path = el('path', { 'class': 'timeline__path', d: d });
    svg.appendChild(path);

    // Measure how far along the line each dot is, so it can pop in when reached.
    var measure = el('path', { d: '' });
    measure.style.visibility = 'hidden';
    svg.appendChild(measure);
    timeline.prepend(svg);

    var dots = anchors.map(function (ay, i) {
      measure.setAttribute('d', 'M' + pts[0][0] + ',' + pts[0][1] + smooth(pts, 0, anchorIndex[i]));
      var future = items[i].classList.contains('timeline__future');
      var dot = el('circle', {
        'class': 'timeline__dot' + (future ? ' timeline__dot--future' : ''),
        cx: X, cy: ay, r: future ? 5 : 5.5
      });
      svg.appendChild(dot);
      return { node: dot, at: anchorIndex[i] === 0 ? 0 : measure.getTotalLength() };
    });
    measure.remove();

    var length = path.getTotalLength();
    line = { svg: svg, path: path, dots: dots, length: length };

    if (motionOK) {
      path.style.strokeDasharray = length + ' ' + length;
      draw();
    }
  }

  // Draw the line as the timeline scrolls up the screen.
  function draw() {
    if (!line || !motionOK) return;
    var r = timeline.getBoundingClientRect();
    var vh = window.innerHeight;
    var progress = (vh * 0.75 - r.top) / (r.height * 0.95);
    progress = Math.max(0, Math.min(1, progress));
    var drawn = line.length * progress;
    line.path.style.strokeDashoffset = (line.length - drawn).toFixed(1);
    line.dots.forEach(function (dot) {
      dot.node.classList.toggle('is-on', drawn >= dot.at - 2);
    });
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; draw(); });
  }

  var resizeTimer;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(buildLine, 150);
  }

  buildLine();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildLine);
  window.addEventListener('load', buildLine);
  window.addEventListener('resize', onResize);
  if (motionOK) window.addEventListener('scroll', onScroll, { passive: true });

  if (!motionOK) return;

  /* ------------------------------------------------------------
     Gentle scroll-in for each section
     ------------------------------------------------------------ */
  var groups = [
    '.quote > *',
    '.focus-band__head > *',
    '.interests > .interest',
    '.approach',
    '.section-head > *',
    '.timeline > li',
    '.strengths > .strength',
    '.cards > .card',
    '.recap__intro > *',
    '.recap__body > *',
    '.focus__main > *',
    '.focus__side > .fact',
    '.contact > *',
    '.site-footer'
  ];

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });

  groups.forEach(function (selector) {
    var parents = new Map();
    document.querySelectorAll(selector).forEach(function (node) {
      var i = parents.get(node.parentNode) || 0;
      parents.set(node.parentNode, i + 1);
      node.style.setProperty('--delay', Math.min(i * 0.1, 0.5) + 's');
      node.classList.add('reveal');
      observer.observe(node);
    });
  });

  // Once the photo has finished appearing, let it drift slowly.
  var photo = document.querySelector('.hero__photo');
  if (photo) {
    photo.addEventListener('animationend', function once(e) {
      if (e.animationName !== 'bloom') return;
      photo.removeEventListener('animationend', once);
      photo.classList.add('is-settled');
    });
  }
})();
