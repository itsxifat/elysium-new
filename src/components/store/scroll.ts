/** Runs `check` now and at most once a frame while the page scrolls or resizes; returns the cleanup. */
export function onScrollFrame(check: () => void) {
  let raf = 0;
  const on = () => {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        check();
      });
  };
  check();
  window.addEventListener('scroll', on, { passive: true });
  window.addEventListener('resize', on);
  return () => {
    window.removeEventListener('scroll', on);
    window.removeEventListener('resize', on);
    cancelAnimationFrame(raf);
  };
}
