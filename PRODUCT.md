# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: clients and recruiters looking at Saksham Bhatia's portfolio, deciding whether to hire him for interactive, 3D or frontend work. They arrive from the portfolio's side-projects list, usually on a laptop, and give the site a minute or two.

The site is styled as a launch page for gamers, but gamers are the costume, not the audience. Success is a visitor leaving with "he can build anything interactive", and ideally plugging in a controller to try it.

## Product Purpose

A concept launch site for HG-1, an invented game controller by an invented maker, Meniscus. It exists to show, in one place:

- real-time 3D modelled entirely in code
- live hardware input through the Gamepad API
- custom shaders
- scroll-driven storytelling

It also ships one useful tool, a gamepad test bench.

## Positioning

Most "product launch" showcase sites are scroll-driven video or renders. This one is live:

- The controller is a real-time object that copies a physical controller plugged into the visitor's own machine.
- The test bench measures that visitor's real hardware.

A site built from renders can't copy that.

## Operating Context

- Linked from the portfolio's "Side projects" list. Deployed on Vercel from its own GitHub repo.
- Visitors may or may not own a controller. Keyboard and mouse must deliver the full experience, and a controller is an upgrade.
- Desktop Chrome, Edge and Safari first. Phones must get a working, lighter version.

## Capabilities and Constraints

- An HG-1 controller modelled in code (React Three Fiber). It uses no external model files, so all geometry is original.
- It tilts toward the cursor, lights its buttons on key presses, and copies a connected gamepad.
- Scrolling takes it apart into its parts: shell, triggers, sticks, haptic motors, battery.
- Section transitions and image reveals use a liquid-metal shader.
- Colourway picker.
- Gamepad test bench: stick drift, trigger travel, input timing, all measured from the real device.
- Stack: Vite, React, R3F, GSAP ScrollTrigger, Lenis, custom GLSL.
- Must support reduced motion, a lighter mobile mode, and a low-power mode.
- Not a real product: there is no price, release date or stock.

## Brand Commitments

- Product name **HG-1**, maker **Meniscus**. Hg is mercury's chemical symbol; a meniscus is the curved surface of a liquid. Liquid metal is the identity's root.
- Visibly different from Saksham's other two pieces: the Tarunya storefront (warm, editorial) and his Swiss-grid portfolio.
- User direction: the design should be "absolutely out of the world".

## Evidence on Hand

None. HG-1 is fictional. Do not invent reviews, press quotes, awards, pre-order counts, battery-life or latency claims presented as measured, partners or prices. Specs may appear only as clearly fictional design targets.

Credit: "Concept by Saksham Bhatia", linking to the portfolio, plus short build notes on how it's made.

## Product Principles

1. **Live over rendered.** Anything that could be a video should instead respond to the visitor.
2. **Hardware is the hook.** Plugging in a controller should feel like discovering a secret, and should never be required.
3. **Honest fiction.** It is a concept, and the site says so plainly at the end without breaking the spell early.
4. **Craft is the proof.** Every interaction should be the kind of detail a client would want for their own product.

## Accessibility & Inclusion

- Full keyboard use.
- `prefers-reduced-motion` gives a calm version with no exploding or liquid floods.
- Text stays readable over 3D.
- Never rely on flashing. No strobe effects.
