// Site navigation (templates/partials/navigation.njk): dropdowns on desktop, full-screen menu on small screens.
(function () {
  var nav = document.querySelector('.nx');
  if (!nav) return;
  nav.classList.add('nx-js');
  var burger = nav.querySelector('.nx-burger');
  var items = Array.prototype.slice.call(nav.querySelectorAll('.nx-dd'));
  var desktop = window.matchMedia('(min-width: 1024px)');
  var timer;

  function set(dd, open) {
    dd.classList.toggle('is-open', open);
    dd.querySelector('.nx-top').setAttribute('aria-expanded', String(open));
  }
  function closeAll(except) { items.forEach(function (d) { if (d !== except) set(d, false); }); }
  function setMenu(open) {
    nav.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('nx-lock', open);
    burger.setAttribute('aria-expanded', String(open));
    if (!open) closeAll();
  }

  items.forEach(function (dd) {
    var btn = dd.querySelector('.nx-top');
    var pointer = '';
    btn.addEventListener('pointerdown', function (e) { pointer = e.pointerType; });
    btn.addEventListener('click', function (e) {
      // With a mouse on desktop, hovering has already opened the panel, so a click keeps it open.
      var mouse = desktop.matches && e.detail > 0 && pointer === 'mouse';
      var open = mouse || !dd.classList.contains('is-open');
      closeAll(dd);
      set(dd, open);
    });
    dd.addEventListener('pointerenter', function (e) {
      if (!desktop.matches || e.pointerType !== 'mouse') return;
      clearTimeout(timer);
      closeAll(dd);
      set(dd, true);
    });
    dd.addEventListener('pointerleave', function (e) {
      if (!desktop.matches || e.pointerType !== 'mouse') return;
      clearTimeout(timer);
      timer = setTimeout(function () { set(dd, false); }, 180);
    });
    dd.addEventListener('focusout', function (e) {
      if (desktop.matches && e.relatedTarget && !dd.contains(e.relatedTarget)) set(dd, false);
    });
  });

  burger.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
  document.addEventListener('click', function (e) { if (desktop.matches && !nav.contains(e.target)) closeAll(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = items.filter(function (d) { return d.classList.contains('is-open'); })[0];
    if (open) { set(open, false); if (open.contains(document.activeElement)) open.querySelector('.nx-top').focus(); }
    else if (nav.classList.contains('is-open')) { setMenu(false); burger.focus(); }
  });
  // Links such as /#contact can stay on the same page, so close the menu when one is followed.
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) { closeAll(); setMenu(false); } });
  desktop.addEventListener('change', function () { setMenu(false); });
})();
