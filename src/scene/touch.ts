import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { type ButtonId, virtualPress, virtualStick } from '../lib/input';

// Mouse and touch on the 3D controller. Every part you can press on a real pad can be pressed
// here: buttons sink while held, triggers squeeze in while held, sticks drag, the d-pad reads
// which arm you hit. All of it goes through the same input layer as keys and a real pad.

type PE = ThreeEvent<PointerEvent>;

/** Presses that started on page UI (links, buttons, the HMI, the sheet) belong to the page. */
function fromPage(e: PE) {
  const t = e.nativeEvent.target as Element | null;
  return !!t?.closest?.('a, button, summary, input, label, details, [role="radio"], .hmi, .sheet, .callout, .padhud, .keymap');
}
const kindOf = (e: PE) => (e.nativeEvent.pointerType === 'touch' ? 'touch' : 'mouse');

let cursorOwner = 0;
function setCursor(c: string) {
  document.documentElement.style.cursor = c;
}
function hover(c: string) {
  return {
    onPointerOver: (e: PE) => {
      if (e.nativeEvent.pointerType === 'touch') return;
      e.stopPropagation();
      cursorOwner++;
      setCursor(c);
    },
    onPointerOut: (e: PE) => {
      e.stopPropagation();
      cursorOwner = Math.max(0, cursorOwner - 1);
      if (!cursorOwner) setCursor('');
    },
  };
}

/** Pressing or dragging a 3D part must not select the page text around it. */
const stopSelect = (ev: Event) => ev.preventDefault();
function noSelect(pointerId: number) {
  document.addEventListener('selectstart', stopSelect);
  onRelease(pointerId, () => document.removeEventListener('selectstart', stopSelect));
}

/** Run `release` once, when this pointer lets go anywhere on the page. */
function onRelease(pointerId: number, release: () => void) {
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return;
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    release();
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

export function pressable(id: ButtonId) {
  return {
    ...hover('pointer'),
    onPointerDown: (e: PE) => {
      if (fromPage(e) || e.nativeEvent.button > 0) return;
      e.stopPropagation();
      noSelect(e.nativeEvent.pointerId);
      virtualPress(id, true, kindOf(e));
      onRelease(e.nativeEvent.pointerId, () => virtualPress(id, false));
    },
  };
}

/** The d-pad: whichever arm is nearest to where you pressed. */
export function dpadPressable(center: () => THREE.Object3D | null) {
  const local = new THREE.Vector3();
  return {
    ...hover('pointer'),
    onPointerDown: (e: PE) => {
      const c = center();
      if (!c || fromPage(e) || e.nativeEvent.button > 0) return;
      e.stopPropagation();
      noSelect(e.nativeEvent.pointerId);
      c.worldToLocal(local.copy(e.point));
      const id: ButtonId = Math.abs(local.x) > Math.abs(local.y) ? (local.x > 0 ? 'RIGHT' : 'LEFT') : local.y > 0 ? 'UP' : 'DOWN';
      virtualPress(id, true, kindOf(e));
      onRelease(e.nativeEvent.pointerId, () => virtualPress(id, false));
    },
  };
}

// A finger dragging a stick must not scroll the page underneath it.
let dragCount = 0;
const block = (ev: TouchEvent) => ev.preventDefault();

/** Sticks drag in screen space; a quick tap without moving is a stick click. */
export function draggableStick(side: 'l' | 'r') {
  return {
    ...hover('grab'),
    onPointerDown: (e: PE) => {
      if (fromPage(e) || e.nativeEvent.button > 0) return;
      e.stopPropagation();
      noSelect(e.nativeEvent.pointerId);
      const kind = kindOf(e);
      const x0 = e.nativeEvent.clientX;
      const y0 = e.nativeEvent.clientY;
      const t0 = performance.now();
      const reach = kind === 'touch' ? 52 : 70;
      let moved = false;
      if (dragCount++ === 0) document.addEventListener('touchmove', block, { passive: false });
      setCursor('grabbing');
      virtualStick(side, 0, 0, true, kind);
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== e.nativeEvent.pointerId) return;
        const dx = ev.clientX - x0;
        const dy = ev.clientY - y0;
        if (Math.hypot(dx, dy) > 6) moved = true;
        virtualStick(side, dx / reach, dy / reach, true, kind);
      };
      addEventListener('pointermove', move);
      onRelease(e.nativeEvent.pointerId, () => {
        removeEventListener('pointermove', move);
        if (--dragCount === 0) document.removeEventListener('touchmove', block);
        setCursor(cursorOwner ? 'grab' : '');
        virtualStick(side, 0, 0, false);
        if (!moved && performance.now() - t0 < 320) {
          const id = side === 'l' ? 'LS' : 'RS';
          virtualPress(id, true, kind);
          setTimeout(() => virtualPress(id, false), 140);
        }
      });
    },
  };
}
