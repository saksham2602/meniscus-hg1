# HG-1 by Meniscus

A concept launch site for an invented game controller. It's styled as a factory end-of-line test station, and you are the tester. Plug in a real controller and the site tests it.

Live: https://hg1-meniscus.vercel.app

## What's in it

- **A controller modelled entirely in code.** No model files and no image textures. The shell is drawn as a 2D outline, extruded and sculpted with three.js. Its finishes, including the patterned special runs, are drawn by a shader. X-ray mode shows the generated geometry.
- **Live hardware input.** The Gamepad API drives everything: press a button and the 3D unit turns to show that part. The whole site can be used from a controller, with stick scrolling, a focus ring, combos and rumble.
- **A working controller tester.** The bench measures stick drift, stick circularity, trigger travel, button hold times and report rate on whatever you're holding.
- **Liquid metal.** A raw WebGL shader floods the screen and drains as you scroll.

Keyboard, mouse and touch work too.

## Run it

```bash
npm install
npm run dev
```

`npm run build` type-checks and builds to `dist/`.

## Stack

React 19, TypeScript, Vite, three.js with React Three Fiber and drei, and Lenis for scrolling. The shell geometry is generated in a Web Worker, so the page stays responsive while it builds.

## Notes

HG-1 and Meniscus are made up. Every spec on the site is a design target, not a measurement. Fonts: Tanker and Supreme from Fontshare, and JetBrains Mono.

Built by [Saksham Bhatia](https://iamsaksham.vercel.app).
