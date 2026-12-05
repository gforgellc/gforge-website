# GForge, LLC website

Static website for **GForge, LLC** (Gabriel Morales): website design, social media management and business promotion. *Forging Ideas Into Impact.*

## What's inside

```
index.html        the whole site (one page)
css/style.css     styles
js/intro.js       8-bit splash intro: pixel-art blacksmith animation
js/chiptune.js    NES-style sound chip (2 pulse, triangle, noise channels) that plays the intro music and effects
js/main.js        menu, scroll reveals, gallery lightbox
images/           the 8 GForge brand images (web-optimized)
favicon.svg       orange "G" icon
```

No build step and no dependencies. Open `index.html` in a browser to preview.

## The intro

* Visitors see the forge burning with a **PRESS START** button (browsers only allow sound after a click).
* The smith walks in, pushes a bar of metal into the forge, the fire roars, and he pulls out a glowing sword and raises it, then the GFORGE title appears and the site opens (about 11 seconds).
* **SKIP INTRO** (or the Esc key) jumps straight to the site, and **SOUND** toggles the music.
* It plays once per browser session. Add `?intro` to the URL or click **Replay intro** in the footer to watch it again.

## Push to GitHub

1. Create a new empty repository on GitHub (for example `gforge-website`). Don't add a README.
2. In a terminal, inside this folder:

```bash
git init
git add .
git commit -m "GForge website with 8-bit forge intro"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/gforge-website.git
git push -u origin main
```

## Put it online

* **Netlify** (your current host): in your existing Netlify site go to *Site configuration > Build & deploy > Link repository*, pick this repo, leave the build command empty and set the publish directory to `/`. Every push then updates gforge-website.netlify.app.
* **GitHub Pages**: in the repo go to *Settings > Pages*, choose *Deploy from a branch*, branch `main`, folder `/ (root)`.
