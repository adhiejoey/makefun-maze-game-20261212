// input.js — keyboard and mouse for the courier: WASD/arrows walk, Shift sprints,
// click a corridor to auto-walk there, P pauses, R restarts, M mutes, Enter confirms.

export class CourierInput {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.hooks = hooks;
    canvas.tabIndex = 0;
    canvas.focus();

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) hooks.onKey(k, e);
      this.keys.add(k);
      hooks.onAnyInput();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      hooks.onAnyInput();
      hooks.onClick(x, y);
    });
  }

  // Unit-ish direction from held keys; diagonals are normalised by the mover.
  direction() {
    let dx = 0, dy = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) dy -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dy += 1;
    return { dx, dy };
  }

  sprinting() { return this.keys.has('shift'); }
  anyWalkKey() { const d = this.direction(); return d.dx !== 0 || d.dy !== 0; }
}
