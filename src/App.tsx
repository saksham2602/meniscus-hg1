/*
THESIS: HG-1's site is its factory service mode. The visitor is the operator at Station 04 and
tests the unit with their own keyboard or controller; it refuses the launch-page default of a
spinning render over a feature grid.
OWN-WORLD: slate ESD mat under one inspection lamp, a machined aluminium jig and HMI bar, hazard
yellow as tape, clamps and armed keys, thermal-receipt test sheet, liquid mercury between steps.
Tanker stamps, Supreme speaks, JetBrains Mono prints.
STORY: press a button and the pad answers; scroll and it comes apart; the cell floods; pour a
finish; run the bench on your own hardware; the sheet is stamped with what you actually did.
FIRST VIEWPORT: HG-1 in the lit jig, centre right; the name stamped huge at left; the test sheet
clipped at right; "Press any button to begin test" bottom left, the primary action.
FORM: Service Mode, grounded list #4, seed 1b972147, staging: the test sequence itself.
*/
import Lenis from 'lenis';
import { useEffect } from 'react';
import { startChecks } from './lib/checks';
import { startInspect } from './lib/inspect';
import { setScroller, startPadNav } from './lib/padnav';
import { capture, startInput } from './lib/input';
import { STATIONS, type StationId, getState, live, setState, useStore } from './lib/store';
import { Liquid } from './liquid/Liquid';
import { Stage } from './scene/Stage';
import { Bench } from './sections/Bench';
import { Fill } from './sections/Fill';
import { Finish } from './sections/Finish';
import { Input } from './sections/Input';
import { Pass } from './sections/Pass';
import { Teardown } from './sections/Teardown';
import { Boot } from './ui/Boot';
import { Hmi } from './ui/Hmi';
import { PadHud } from './ui/PadHud';
import { XrayCard } from './ui/XrayCard';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function rise(p: number, a: number, b: number, c: number, d: number) {
  // 0 before a, 0..1 over a..b, 1 until c, 1..2 over c..d, then 2.
  if (p <= a) return 0;
  if (p < b) return (p - a) / (b - a);
  if (p <= c) return 1;
  if (p < d) return 1 + (p - c) / (d - c);
  return 2;
}

export default function App() {
  const booted = useStore((s) => s.booted);

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    const weak = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4 || !!nav.connection?.saveData;
    setState({ reduced, quality: weak ? 'eco' : 'full' });
    startInput();
    startChecks();
    startInspect();

    const lenis = reduced ? null : new Lenis({ lerp: 0.1, wheelMultiplier: 0.9 });
    setScroller(lenis);
    startPadNav();
    const sections = STATIONS.map((s) => document.getElementById(s.id)!);
    const passFlood = document.querySelector<HTMLElement>('[data-flood]')!;

    let raf = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      lenis?.raf(t);
      const vh = innerHeight;
      let S = 0;
      let station: StationId = 'input';
      sections.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        // Pinned, scroll-driven stations are several screens tall and scrub across their own
        // length. A plain one-screen station that grows a little (a panel opening, text
        // wrapping) must still count as one screen, or a few pixels would read as "done".
        const p = clamp01(-r.top / (r.height > vh * 1.5 ? r.height - vh : vh));
        live.progress[STATIONS[i].id] = p;
        S += p;
        if (r.top <= vh * 0.5) station = STATIONS[i].id;
      });
      live.S = S;
      const fr = passFlood.getBoundingClientRect();
      const pp = clamp01(-fr.top / Math.max(1, fr.height - vh));
      const fillFlood = rise(live.progress.fill, 0, 0.3, 0.62, 0.95);
      // Pass: the liquid rises while the section slides in (so the certificate is never seen
      // before it), holds, then drains once to reveal it; the stamp lands after the drain.
      const entering = clamp01(1 - fr.top / vh);
      const passF = fr.top > 0 ? clamp01((entering - 0.25) / 0.6) : pp < 0.05 ? 1 : pp < 0.36 ? 1 + (pp - 0.05) / 0.31 : 2;
      live.flood = fillFlood > 0 && fillFlood < 2 ? fillFlood : passF > 0 && passF < 2 ? passF : 0;
      if (getState().station !== station) setState({ station });
      capture.keys = station === 'input' || station === 'bench';
    };
    raf = requestAnimationFrame(loop);

    const move = (e: PointerEvent) => {
      live.px = (e.clientX / innerWidth) * 2 - 1;
      live.py = (e.clientY / innerHeight) * 2 - 1;
    };
    addEventListener('pointermove', move, { passive: true });

    // In-page links go through Lenis so they glide like the wheel does.
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      // Links that steer the scroll themselves (the HMI steps) have already handled it.
      if (!a || !lenis || e.defaultPrevented) return;
      const target = document.querySelector(a.getAttribute('href')!);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target as HTMLElement, { duration: 1.6 });
    };
    document.addEventListener('click', click);

    return () => {
      cancelAnimationFrame(raf);
      lenis?.destroy();
      removeEventListener('pointermove', move);
      document.removeEventListener('click', click);
    };
  }, []);

  return (
    <div className={`app ${booted ? 'is-booted' : ''}`}>
      <a className="skip" href="#bench">
        Skip to the controller tester
      </a>
      <Boot />
      <Hmi />
      <div className="tape" aria-hidden />
      <Stage />
      <main>
        <Input />
        <Teardown />
        <Fill />
        <Finish />
        <Bench />
        <Pass />
      </main>
      <Liquid />
      <PadHud />
      <XrayCard />
    </div>
  );
}
