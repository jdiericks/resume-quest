// Virtual joystick (left) and action button (right), pointer events only. Shown on coarse-pointer devices.
export const touch = { x: 0, y: 0 };

export function initTouch(onAction, onBuild) {
  if (!matchMedia('(pointer: coarse)').matches) return false;
  document.body.classList.add('touch');
  // A phone zooms in on a double tap and offers no way back out. The second of two quick taps is swallowed (links and fields
  // excepted, and the round buttons listen for the press, not the tap), and a pinch does nothing.
  let lastTap = 0;
  document.addEventListener('touchend', e => { if (e.timeStamp - lastTap < 350 && !e.target.closest('a, input, textarea, label')) e.preventDefault(); lastTap = e.timeStamp; }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());
  const joy = document.getElementById('joy'), knob = joy.firstElementChild, R = 40;
  let id = null, cx = 0, cy = 0;
  joy.addEventListener('pointerdown', e => { id = e.pointerId; cx = e.clientX; cy = e.clientY; joy.setPointerCapture(id); });
  joy.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    touch.x = Math.abs(dx) > 8 ? dx / R : 0; touch.y = Math.abs(dy) > 8 ? dy / R : 0;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  const end = e => { if (e.pointerId !== id) return; id = null; touch.x = touch.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
  document.getElementById('btnA').addEventListener('pointerdown', e => { e.preventDefault(); onAction(); });
  document.getElementById('btnB').addEventListener('pointerdown', e => { e.preventDefault(); onBuild?.(); });
  return true;
}
