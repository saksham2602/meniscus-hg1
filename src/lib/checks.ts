import { input, onInput } from './input';
import { markTested } from './store';

// Watches the input stream and ticks checks on the test sheet. A check passes only
// when the operator really exercised that part: full stick reach, full trigger travel.
let started = false;
export function startChecks() {
  if (started) return;
  started = true;
  const bumpers = { LB: false, RB: false };
  onInput((e) => {
    if (e.type !== 'press') return;
    const id = e.id;
    if (id === 'A' || id === 'B' || id === 'X' || id === 'Y') markTested(id);
    else if (id === 'UP' || id === 'DOWN' || id === 'LEFT' || id === 'RIGHT') markTested('DPAD');
    else if (id === 'LB' || id === 'RB') {
      bumpers[id] = true;
      if (bumpers.LB && bumpers.RB) markTested('BUMPERS');
    } else if (id === 'START' || id === 'SELECT') markTested('START');
    else if (id === 'LS' || id === 'RS') markTested('CLICK');
  });
  const loop = () => {
    if (input.buttons.LT > 0.97) markTested('LT');
    if (input.buttons.RT > 0.97) markTested('RT');
    if (Math.hypot(input.lx, input.ly) > 0.9) markTested('STICK_L');
    if (Math.hypot(input.rx, input.ry) > 0.9) markTested('STICK_R');
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
