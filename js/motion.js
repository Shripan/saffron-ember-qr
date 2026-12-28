/**
 * TableQR — 90/120fps GPU-Accelerated 3D Motion Engine (Zero Dependencies)
 * Uses rAF-batched CSS transform custom properties (--rx, --ry, --mx, --my)
 * so only the compositor thread runs during tilt, glare, and scroll reveals.
 */
(function (global) {
  'use strict';

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let observer = null;
  let activeCard = null;
  let rafId = 0;
  let pendingState = null;
  let initialBatchDone = false;

  function ensureObserver() {
    if (observer || prefersReduced || typeof IntersectionObserver === 'undefined') return;
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove('will-enter');
            entry.target.classList.add('in-view');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -24px 0px', threshold: 0.04 }
    );
  }

  function applyPending() {
    rafId = 0;
    if (!pendingState) return;
    const { el, rx, ry, mx, my, lift } = pendingState;
    pendingState = null;
    if (!el || !el.isConnected) return;
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--mx', `${mx.toFixed(1)}%`);
    el.style.setProperty('--my', `${my.toFixed(1)}%`);
    el.style.setProperty('--lift', `${lift}px`);
  }

  function scheduleUpdate(el, rx, ry, mx, my, lift) {
    pendingState = { el, rx, ry, mx, my, lift };
    if (!rafId) rafId = window.requestAnimationFrame(applyPending);
  }

  function resetCard(el) {
    if (!el) return;
    el.classList.remove('is-tilting');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
    el.style.setProperty('--lift', '0px');
  }

  function bind3DCard(el, maxTilt, liftPx) {
    if (el.dataset.motion3d === '1' || prefersReduced) return;
    el.dataset.motion3d = '1';

    el.addEventListener('pointerenter', () => {
      if (activeCard && activeCard !== el) resetCard(activeCard);
      activeCard = el;
      el.classList.add('is-tilting');
    }, { passive: true });

    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return; // keep mobile scrolling buttery smooth
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      const ry = (px - 0.5) * (maxTilt * 2);
      const rx = (0.5 - py) * (maxTilt * 2);
      scheduleUpdate(el, rx, ry, px * 100, py * 100, liftPx);
    }, { passive: true });

    el.addEventListener('pointerleave', () => {
      if (activeCard === el) activeCard = null;
      resetCard(el);
    }, { passive: true });

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      el.classList.add('is-tilting');
      scheduleUpdate(el, 2.5, 0, 50, 35, 2);
    }, { passive: true });

    el.addEventListener('pointerup', () => resetCard(el), { passive: true });
    el.addEventListener('pointercancel', () => resetCard(el), { passive: true });
  }

  function applyReveal(el, delayMs) {
    if (el.dataset.revealed3d === '1') return;
    el.dataset.revealed3d = '1';
    el.classList.add('reveal-3d');
    el.style.setProperty('--reveal-delay', `${delayMs}ms`);

    // Above-the-fold cards animate in immediately (never stuck hidden!)
    const rect = el.getBoundingClientRect();
    if (!observer || rect.top < window.innerHeight * 1.15) {
      el.classList.add('in-view');
    } else {
      el.classList.add('will-enter');
      observer.observe(el);
    }
  }

  function enhanceMenu() {
    if (prefersReduced) return;
    ensureObserver();

    const featured = document.querySelectorAll('.featured-card');
    featured.forEach((el, i) => {
      bind3DCard(el, 8, 8);
      if (!initialBatchDone) applyReveal(el, Math.min(i, 5) * 45);
    });

    const dishes = document.querySelectorAll('.dish-card');
    dishes.forEach((el, i) => {
      bind3DCard(el, 5.5, 5);
      if (!initialBatchDone) applyReveal(el, Math.min(i, 8) * 32);
    });

    if (featured.length > 0 || dishes.length > 0) {
      initialBatchDone = true;
    }
  }

  function init() {
    enhanceMenu();
    const main = document.getElementById('main-view');
    if (main && typeof MutationObserver !== 'undefined') {
      let timer = 0;
      const mo = new MutationObserver(() => {
        if (timer) return;
        timer = window.requestAnimationFrame(() => {
          timer = 0;
          enhanceMenu();
        });
      });
      mo.observe(main, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.Motion3D = { enhanceMenu };
})(window);
