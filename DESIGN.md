---
name: HG-1 by Meniscus
description: Factory service mode for a liquid-metal game controller. The site is the end-of-line test station.
colors:
  mat: "#171b1f"
  mat-deep: "#0b0d0f"
  mat-lift: "#2a3138"
  aluminium: "#c9ced2"
  aluminium-light: "#eef0f1"
  aluminium-shade: "#7d868c"
  brass: "#d9ba7c"
  brass-light: "#f2e0b6"
  brass-deep: "#8f713a"
  ink: "#11161a"
  soft: "#9aa3aa"
  receipt: "#eeebe3"
  receipt-ink: "#25231e"
  receipt-faint: "#9a9482"
  pass: "#2f7d57"
  stamp-red: "#a3352a"
finishes:
  raw-mercury: { color: "#e3e7ea", metalness: 1, roughness: 0.1 }
  champagne: { color: "#d9ba7c", metalness: 1, roughness: 0.24 }
  graphite: { color: "#30363c", metalness: 0.75, roughness: 0.36 }
  cobalt: { color: "#2c4f93", metalness: 0.8, roughness: 0.28 }
  merc: { color: "#a0101c", accent: "#0b0c0e", pattern: split-mask, metalness: 0.35, roughness: 0.34 }
  ichor: { color: "#060708", accent: "#d0142c", pattern: pulsing-veins, metalness: 0.45, roughness: 0.1 }
  magma: { color: "#0d0c0b", accent: "#ff5416", pattern: glowing-cracks, metalness: 0.2, roughness: 0.42 }
typography:
  display:
    fontFamily: "Tanker, Impact, sans-serif"
    fontSize: "clamp(5.5rem, 17vw, 16rem)"
    fontWeight: 400
    lineHeight: 0.8
  headline:
    fontFamily: "Tanker, Impact, sans-serif"
    fontSize: "clamp(2.75rem, 6vw, 5.5rem)"
    fontWeight: 400
    lineHeight: 0.9
  body:
    fontFamily: "Supreme, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Supreme, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    letterSpacing: "0.12em"
  readout:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.75
rounded:
  key: "10px"
  panel: "12px"
  pill: "999px"
spacing:
  frame: "clamp(20px, 4vw, 56px)"
  hmi: "56px"
components:
  key-cap:
    backgroundColor: "{colors.aluminium-light}"
    textColor: "{colors.ink}"
    rounded: "{rounded.key}"
    height: "46px"
  key-cap-armed:
    backgroundColor: "{colors.brass}"
    textColor: "{colors.ink}"
  hmi-bar:
    backgroundColor: "rgb(20 24 28 / 0.86)"
    textColor: "{colors.aluminium-light}"
    height: "{spacing.hmi}"
  test-sheet:
    backgroundColor: "{colors.receipt}"
    textColor: "{colors.receipt-ink}"
    typography: "{typography.readout}"
---

# Design System: HG-1 by Meniscus

## Overview

**Creative North Star: "Station 04"**

The whole site is the hidden factory service mode of an invented controller. It is the end-of-line test cell where each HG-1 is clamped into a machined jig under an inspection lamp, filled with liquid metal, probed and stamped. The visitor is the operator.

Everything on screen is a physical machine part, never a web card: the HMI bar, the jig, key caps, the test-sheet printout, the tape, the anodising tanks. It is lit like a dim cell with one bright lamp: a graphite mat, pools of light, and chrome that reflects the lamp. Brass is the one warm metal, used on the parts a hand would touch.

It refuses two defaults. One is the gaming-hardware look: a black void, RGB neon glow, a rotating render, glitch type. The other is its opposite, the white Apple-style product page.

**Key characteristics:**
- Machined, tactile, lamp-lit.
- Brass is a material: tape, clamps, armed keys, the stick rings. It isn't a glow.
- Data is printed on the test sheet, never floated in neon.
- Liquid metal moves between steps, and every effect answers to real input.

## Colors

- **Ground:** a graphite mat (`mat`, `mat-deep`, `mat-lift`) under one warm lamp pool.
- **The machine's own surfaces:** machined aluminium.
- **Brass:** anything armed, live or asking for a hand.
- **Receipt paper:** results.
- **Pass green** and **stamp red** appear only as test results, on the stamp and the sheet.
- **Brass is never body text on the mat.** It goes on key caps, tape, clamps, stamps, leader lines and HUD accents, with ink text on top where it is a fill.
- **Secondary text on the mat** uses `soft` (`#9aa3aa`), a cool steel tint, never neutral grey.

### Shell finishes

Seven finishes are poured onto the controller: four plain anodises and three special runs. The page opens in Ichor. A special run has a second colour, a pattern drawn by the shell shader in the shell's own coordinates, and a tinted back shell. Their names, colours and material values are in the front matter. A new special run should have its own pattern and an original name, and should not recreate an existing character's costume.

## Typography

- **Tanker:** stamped industrial display, for the product name and section headlines only.
- **Supreme:** the operator's voice, for body, labels and the HMI.
- **JetBrains Mono:** only for what a machine prints or measures: the test sheet, readouts, serials, live values and the controller hint strip. It is never decoration.
- **Labels:** tracked uppercase lives in the HMI bar, key captions and instrument overlays. It's the machine's own grammar, not an eyebrow over every section.

## Layout

- Full-bleed stations, one per scroll step, each with the controller as the subject.
- **Scroll-driven stations** (Teardown, Fill, Finish, Pass) are several screens tall and pinned. Their scroll progress scrubs the 3D scene.
- **One-screen stations** always count as exactly one screen. Anything that opens inside them (the key map) overlays the page instead of growing the section.
- The fixed WebGL canvas sits under the DOM. The DOM carries all text and controls, so everything stays accessible. Pointer events reach the 3D controller from the whole document, and only its pressable parts are hit-tested.
- Frame padding: `clamp(20px, 4vw, 56px)`.
- **On phones:**
  - Stations stack.
  - The hero controller fills the width, because it is the test itself.
  - The keyboard legend is hidden on touch screens.

## Elevation & Depth

Physical depth only:
- Machined parts have a hard bottom edge (a 5px offset in a darker tone) plus a soft drop shadow.
- Paper sits on the mat with a long soft shadow.

Instrument overlays sit above the 3D scene: the HMI bar, the controller hint strip, the key map panel and the X-ray card.
- They are dark translucent titanium with a backdrop blur and a brass hairline.
- They are instruments, never content cards.

Light is used only where something really emits it:
- the status LED and the home-button ring
- the rumble resonance field behind the controller
- the X-ray scan line

## Shapes

- Machined radii: 10px keys, 12px panels.
- Tape is a 5px brass-and-graphite hatch.
- Fasteners are drawn as bolts.
- The liquid edge is the only organic shape on the page.

## Components

- **HMI bar:** dark titanium strip with the station steps, the live input source (keyboard, mouse, touch or the pad's name), and switches for X-ray, Lamp and Haptics. Haptics appears only when a pad can rumble.
- **Key cap:** a physical key that depresses on press. Armed keys are brass.
- **Test sheet:** thermal receipt that prints lines as checks pass. Results are right-aligned. The certificate copy also prints the input used, the time on test, and a dashed QC box for the stamp.
- **Stamp:** waits above the paper and lands in the QC box once the liquid has drained. Green PASS when all 12 checks pass, red TESTED otherwise.
- **Callouts:** a bill of materials down the right edge, joined to the parts by brass leader lines. They draw out of their parts and retract last-in, first-out before the section unpins.
- **Inspect tag:** pins to whatever part was just pressed, with a live reading. It is clamped to stay fully on screen.
- **Controller hint strip:** a console-style strip at the bottom right, shown only while a gamepad drives the page. It shows the current mode, a hold-progress line and a toast for combos.
- **X-ray card:** shows triangle and mesh counts taken from the live scene, plus the honest claim that no model file or image file is used.

## Motion and feedback

Every motion answers to an input or to scroll:
- the inspect turn
- the rumble resonance and shake (heavy left motor, light right motor)
- the pour
- the flood and drain
- the stamp landing
- the X-ray sweep

With reduced motion, positions jump instead of easing. Shake, shockwaves and sweeps are off, and a still glow and the end states remain.

## Do's and Don'ts

- Do let the visitor's real input drive the page: keys, mouse, touch, a real controller.
- Do label all fiction plainly. Any spec is a design target, not a measurement.
- Don't use neon glows, gradient text, or cards with icon + heading + text.
- Don't invent reviews, prices, release dates or awards.
