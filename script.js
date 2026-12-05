// Gentle scroll-in animations. If this file doesn't load, the page still shows everything.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;

  document.documentElement.classList.add('js');

  // Things that fade up as they scroll into view.
  // Items in the same group get a small stagger so they arrive one after another.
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
    document.querySelectorAll(selector).forEach(function (el) {
      var i = parents.get(el.parentNode) || 0;
      parents.set(el.parentNode, i + 1);
      el.style.setProperty('--delay', Math.min(i * 0.1, 0.5) + 's');
      el.classList.add('reveal');
      observer.observe(el);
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
