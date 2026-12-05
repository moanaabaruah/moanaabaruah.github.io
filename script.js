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

  // Turn a list of points into one smooth curve (Catmull-Rom → Bézier).
  function smooth(pts, from, to) {
    var d = '';
    for (var i = from; i < to; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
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

    // A loop like a single hand-drawn stroke: swing out, curl back over itself,
    // drop into a wide bowl, then carry on down. dir = which side it curls to.
    function loop(mx, my, r, dir) {
      return [
        [mx + dir * r * 1.0, my - r * 1.4],   // sweep in from one side
        [mx - dir * r * 0.2, my + r * 0.6],   // cut down across the middle
        [mx - dir * r * 1.0, my - r * 0.2],   // swing out the other way
        [mx - dir * r * 0.3, my - r * 1.3],   // over the top
        [mx + dir * r * 0.4, my - r * 0.4],   // back down, crossing itself
        [mx - dir * r * 0.1, my + r * 2.3]    // and on into a wide bowl
      ];
    }

    // Decide up front which gaps get a loop: two or three, never two in a row.
    var gaps = anchors.length - 1;
    var loopAt = {};
    var wanted = Math.min(gaps, gaps >= 4 ? 2 + (rand() < 0.4 ? 1 : 0) : 1);
    for (var tries = 0, placed = 0; placed < wanted && tries < 50; tries++) {
      var g = Math.floor(rand() * gaps);
      if (loopAt[g] || loopAt[g - 1] || loopAt[g + 1]) continue;
      loopAt[g] = true; placed++;
    }

    var span = maxX - minX;
    var pts = [[minX + span * between(0.15, 0.4), anchors[0] - 90]];
    var anchorIndex = [];
    anchors.forEach(function (ay, i) {
      anchorIndex.push(pts.length);
      pts.push([X, ay]);
      if (i === anchors.length - 1) return;

      var gap = anchors[i + 1] - ay;
      if (loopAt[i]) {
        var r = wide ? Math.min(between(34, 46), gap * 0.22) : between(11, 14);
        var dir = rand() < 0.5 ? -1 : 1;
        var mx = between(minX + r * 1.15, maxX - r * 1.15);
        pts = pts.concat(loop(mx, ay + gap * between(0.42, 0.55), r, dir));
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
    '.section-head > *',
    '.timeline > li',
    '.strengths > .strength',
    '.cards > .card',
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
