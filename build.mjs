// Turns the files in content/ into the site's pages. Run: node build.mjs
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';

const read = f => JSON.parse(readFileSync(f, 'utf8'));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const site = read('content/site.json');
const about = read('content/about.json');
const gallery = read('content/gallery.json');
const projects = readdirSync('content/projects').filter(f => f.endsWith('.json'))
  .map(f => ({ slug: f.slice(0, -5), ...read(`content/projects/${f}`) }))
  .sort((a, b) => a.order - b.order);
const cases = projects.filter(p => !p.comingSoon);

// Width and height of a WebP, PNG or JPEG, so pictures never shift the page while loading.
const sizes = new Map();
function size(file) {
  if (sizes.has(file)) return sizes.get(file);
  const b = readFileSync(file);
  let s = null;
  if (b.toString('latin1', 0, 4) === 'RIFF') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') s = [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    else if (kind === 'VP8L') { const n = b.readUInt32LE(21); s = [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
    else s = [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  } else if (b[0] === 0x89) s = [b.readUInt32BE(16), b.readUInt32BE(20)];
  else if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length - 9;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { s = [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; break; }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  if (!s) throw new Error(`Can't read the size of ${file}. Use a WebP, PNG or JPEG picture.`);
  sizes.set(file, s);
  return s;
}

const icons = {
  home: '<path d="M8 1.6 1.9 6.7a1 1 0 0 0-.4.8v5.6c0 .8.6 1.4 1.4 1.4h3.2v-3.4c0-1 .8-1.9 1.9-1.9s1.9.8 1.9 1.9v3.4h3.2c.8 0 1.4-.6 1.4-1.4V7.5a1 1 0 0 0-.4-.8z"/>',
  work: '<rect x="1.8" y="1.8" width="5.4" height="5.4" rx="1.5"/><rect x="8.8" y="1.8" width="5.4" height="5.4" rx="1.5"/><rect x="1.8" y="8.8" width="5.4" height="5.4" rx="1.5"/><rect x="8.8" y="8.8" width="5.4" height="5.4" rx="1.5"/>',
  gallery: '<rect x="4.4" y="2.2" width="7.2" height="11.6" rx="1.8"/><rect x="1" y="4.4" width="2" height="7.2" rx="1"/><rect x="13" y="4.4" width="2" height="7.2" rx="1"/>',
  about: '<circle cx="8" cy="4.6" r="3.1"/><path d="M8 9c-3.300 0-5.800 1.900-5.800 4.400 0 .6.4 1 1 1h9.600c.6 0 1-.4 1-1C13.800 10.900 11.300 9 8 9z"/>',
  target: '<circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="8" r="1.1"/>',
  briefcase: '<path d="M5.4 4.6V3.4c0-.7.5-1.200 1.200-1.200h2.800c.7 0 1.200.5 1.200 1.200v1.200M1.700 8.300c1.900 1 4 1.500 6.300 1.500s4.400-.5 6.300-1.500M8 9v1.500" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linecap="round"/><rect x="1.700" y="4.600" width="12.600" height="9.200" rx="2" fill="none" stroke="currentColor" stroke-width="1.300"/>',
  moon: '<path d="M13.6 9.9A6 6 0 0 1 6.100 2.400a6 6 0 1 0 7.500 7.500z"/>',
  sun: '<circle cx="8" cy="8" r="3.200"/><path d="M8 1.200v1.500M8 13.300v1.500M1.200 8h1.500M13.300 8h1.500M3.200 3.200l1.050 1.050M11.750 11.750l1.050 1.050M3.200 12.800l1.050-1.050M11.750 4.250l1.050-1.050" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round"/>',
  arrow: '<path d="M4.500 11.500 11.500 4.500M5.800 4.500h5.700v5.700" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round"/>',
  copy: '<rect x="5.500" y="5.500" width="8" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.300"/><path d="M3.600 10.400h-.2a1.400 1.400 0 0 1-1.400-1.400V3.900c0-1 .8-1.900 1.900-1.900H9c.8 0 1.400.6 1.400 1.400v.2" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linecap="round"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round"/>',
  menu: '<path d="M2.500 6h11M2.500 10h11" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round"/>',
  down: '<path d="M8 2.500v8M4.600 7.400 8 10.800l3.400-3.400M3 13.500h10" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round"/>',
  prev: '<path d="M9.800 3.500 5.300 8l4.500 4.500" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"/>',
  next: '<path d="M6.200 3.500 10.700 8l-4.500 4.500" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"/>',
  rows: '<path d="M2 3.600h12M2 8h12M2 12.400h12" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
};
const icon = n => `<svg class="i" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${icons[n]}</svg>`;

// LOADER 2, in use: the name fills up.
const loader = `<div class="loader" aria-hidden="true"><span class="loader__name"><span>${esc(site.name)}</span><span class="loader__fill">${esc(site.name)}</span></span><span class="loader__say"><span>Hold tight</span><span>Hi there!</span></span><span class="loader__bar"></span></div>`;
// LOADER 1, kept for later: the percentage on the right. js/site.js explains how to bring it back.
// const loader = `<div class="loader" aria-hidden="true"><span class="loader__line"><i></i></span><span class="loader__count">0%</span></div>`;

function page({ out, id, title, description, body, nav = navPill(id), scripts, image }) {
  const depth = out.split('/').length - 1;
  const root = '../'.repeat(depth) || './';
  const share = site.url && image ? `\n<meta property="og:image" content="${esc(new URL(image, site.url).href)}">` : '';
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">${share}
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="@/assets/icons/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="@/assets/icons/favicon-64.png" sizes="64x64" type="image/png">
<link rel="apple-touch-icon" href="@/assets/icons/favicon-180.png">
<link rel="preload" href="@/assets/fonts/neue-montreal-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="@/assets/fonts/neue-montreal-medium.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="@/css/site.css">
<script>{const c=document.documentElement.classList;c.add('js');let t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';try{t=localStorage.theme||t;if(sessionStorage.seen)c.add('seen')}catch{}document.documentElement.dataset.theme=t}</script>
</head>
<body data-page="${id}">
${loader}
<div class="shutter" aria-hidden="true">${'<i></i>'.repeat(10)}</div>
<a class="skip" href="#main">Skip to content</a>
${body}
${footer()}
${nav}
<p class="toast" role="status"></p>
<script src="@/js/vendor/gsap.min.js" defer></script>
<script src="@/js/vendor/lenis.min.js" defer></script>
${['site', ...scripts].map(s => `<script type="module" src="@/js/${s}.js"></script>`).join('\n')}
</body>
</html>
`.replaceAll('@/', root).replaceAll('src="assets/', `src="${root}assets/`).replaceAll('href="assets/', `href="${root}assets/`);
  mkdirSync(out.replace(/[^/]*$/, '') || '.', { recursive: true });
  writeFileSync(out, html);
}

const themeToggle = `<button class="theme" type="button" aria-label="Switch between light and dark mode">${icon('moon')}${icon('sun')}</button>`;
const links = [['home', 'Home', ''], ['work', 'Work', '#work'], ['gallery', 'Gallery', 'gallery/'], ['about', 'About', 'about/']];
function navPill(current) {
  return `<nav class="dock" aria-label="Main"><div class="pill"><span class="pill__fill"><i></i></span>
<span class="pill__thumb"></span>
${links.map(([id, label, href]) => `<a class="pill__link pill__link--${id}" data-nav="${id}" href="@/${href}"${id === current ? ' aria-current="page"' : ''}>${icon(id)}<span>${label}</span></a>`).join('\n')}
</div>${themeToggle}</nav>`;
}

function caseNav(p) {
  return `<nav class="dock dock--case" aria-label="Main">
<div class="bar"><span class="bar__fill"></span>
<a class="bar__link" href="@/#work" aria-label="${esc(p.title)}. Back to work"><img src="${p.icon}" alt="" width="40" height="40"><span class="bar__text" aria-hidden="true"><span>${esc(p.title)}</span><span>Back to work</span></span></a>
<button class="bar__menu" type="button" aria-expanded="false" aria-controls="menu" aria-label="Open menu">${icon('menu')}</button></div>
<div class="menu" id="menu"><div class="pill">
${links.map(([id, label, href]) => `<a class="pill__link pill__link--${id}" href="@/${href}">${icon(id)}<span>${label}</span></a>`).join('\n')}
</div><button class="menu__close" type="button" aria-label="Close menu">${icon('close')}</button></div>
${themeToggle}</nav>`;
}

const clock = () => `<span class="clock">${esc(site.location)} <time data-tz="${esc(site.timezone)}"></time></span>`;
const contact = (cls = 'btn') => site.email
  ? `<a class="${cls}" href="mailto:${esc(site.email)}">Contact</a>`
  : `<button class="${cls}" type="button" data-soon="My email address is coming soon">Contact</button>`;
const socials = () => `<ul class="socials">${site.socials.filter(s => s.url).map(s => `<li>${s.url
  ? `<a class="link" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`
  : `<button class="link" type="button" data-soon="My ${esc(s.label)} link is coming soon">${esc(s.label)}</button>`}</li>`).join('')}</ul>`;

function footer() {
  const [before] = site.email.split('c');
  return `<footer class="footer"><div class="footer__box">
<div class="footer__lead"><button class="footer__mail" type="button" data-copy="${esc(site.email)}" title="Copy email address">${esc(site.email)}</button>
<a class="footer__contact" href="mailto:${esc(site.email)}"><span class="btn">${/* as wide as the email up to its first c */''}<span class="footer__ghost" aria-hidden="true">${esc(before)}</span><span>Contact</span></span><span class="btn btn--square">${icon('arrow')}</span></a>
<p class="footer__time">${clock()} ${esc(site.timezoneLabel)}</p></div>
${socials()}
</div></footer>`;
}

const img = (src, alt, attrs = 'loading="lazy"') => { const [w, h] = size(src); return `<img src="${src}" alt="${esc(alt)}" width="${w}" height="${h}" decoding="async" ${attrs}>`; };
// A website filmed while it scrolls. The still shows first and stays for people who prefer less motion.
const film = (p, eager) => `<span class="film">${img(p.poster, '', eager ? 'fetchpriority="high"' : 'loading="lazy"')}<video data-src="@/${p.video}" muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video></span>`;
const media = (p, eager) => `<a class="card__media" href="@/work/${p.slug}/" tabindex="-1" aria-hidden="true" style="--brand:${esc(p.color)}">${film(p, eager)}</a>`;
const live = p => `<a class="live" href="${esc(p.live)}" target="_blank" rel="noopener" aria-label="${esc(p.title)}, live site">Live site${icon('arrow')}</a>`;
const views = (a, b, first) => `<div class="views" role="group" aria-label="View">
<button type="button" data-view="grid" aria-pressed="${first === 'grid'}" aria-label="${a}">${icon(first === 'grid' ? 'rows' : 'work')}</button>
<button type="button" data-view="motion" aria-pressed="${first !== 'grid'}" aria-label="${b}">${icon('gallery')}</button></div>`;

const tall = i => [0.94, 0.72, 0.94, 0.94, 0.72, 0.72][i % 6]; // card heights, as a share of the width
// Spread the cards over three columns, always adding to the shortest one.
function columns(list, n) {
  const cols = Array.from({ length: n }, () => ({ h: 0, items: [] }));
  list.forEach((p, i) => {
    const c = cols.reduce((a, b) => (b.h < a.h - 0.01 ? b : a));
    c.items.push([p, i]); c.h += tall(i) + 0.3;
  });
  return cols;
}

const card = (p, i) => p.comingSoon
  ? `<article class="card card--soon" style="order:${i}"><div class="card__media"><span>Coming soon</span></div><div class="card__row"><h3>${esc(p.title)}</h3></div><p>${esc(p.summary)}</p></article>`
  : `<article class="card" style="order:${i};--tall:${tall(i)}">${media(p, i < 3)}<div class="card__row"><h3><a href="@/work/${p.slug}/">${esc(p.title)}</a></h3>${live(p)}</div><p>${esc(p.summary)}</p></article>`;

page({
  out: 'index.html', id: 'home', title: `${site.name} | Design and AI product engineer`, description: site.description, image: cases[0]?.poster, scripts: ['home'],
  body: `<header class="top"><a class="logo" href="@/">${esc(site.name)}</a><div class="top__right">${clock()}${contact('btn btn--small')}</div></header>
<main id="main">
<section class="hero"><h1><span>${esc(site.headline)}</span> ${esc(site.headlineRest)}</h1>
<dl class="facts"><div><dt>${icon('target')}Focused on</dt><dd>${esc(site.focus)}</dd></div><div><dt>${icon('briefcase')}Open to</dt><dd>${esc(site.openTo)}</dd></div></dl></section>
<section class="works" id="work" aria-labelledby="works-title">
<div class="works__head"><h2 id="works-title">Works</h2>${views('Grid view', 'Rotating view', 'grid')}</div>
<div class="grid">${columns(projects, 3).map(c => `<div class="grid__col">${c.items.map(([p, i]) => card(p, i)).join('\n')}</div>`).join('\n')}</div>
<div class="reel" hidden role="region" aria-roledescription="carousel" aria-label="Works, rotating view. Use the left and right arrow keys to turn" tabindex="0">
<canvas aria-hidden="true"></canvas>
<script type="application/json" class="reel__data">${JSON.stringify(cases.map(p => ({ color: p.color, poster: p.poster, video: p.video }))).replaceAll('<', '\\u003c')}</script>
<div class="reel__over">${cases.map(p => `<div class="shot" hidden><h3><a href="@/work/${p.slug}/">${esc(p.title)}</a></h3>${live(p)}</div>`).join('\n')}<span class="reel__count" aria-hidden="true"></span></div>
</div></section>
</main>`,
});

const slugify = s => s.toLowerCase().replace(/\W+/g, '-');
page({
  out: 'gallery/index.html', id: 'gallery', title: `Gallery | ${site.name}`, description: `Website sections and product screens by ${site.name}.`, scripts: ['gallery'],
  body: `<main id="main" class="gallery" data-view="motion">
<div class="gallery__head"><h1>Gallery</h1><div class="gallery__tools">${views('Grid view', 'Moving view', 'motion')}
<div class="filters" role="group" aria-label="Filter"><button type="button" data-filter="all" aria-pressed="true">All</button>${gallery.categories.filter(c => gallery.items.some(g => g.category === c)).map(c => `<button type="button" data-filter="${slugify(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div></div></div>
<div class="stage" aria-hidden="true"><div class="ring"></div></div>
<div class="wall">${gallery.items.map(g => `<button class="wall__item" type="button" data-cat="${slugify(g.category)}" data-label="${esc(g.category)}" data-title="${esc(g.title)}" aria-label="Open ${esc(g.title)}">${img(g.image, '')}</button>`).join('\n')}</div>
</main>
<div class="viewer" role="dialog" aria-modal="true" aria-label="Picture" hidden><div class="viewer__bg"></div><img alt="">
<button class="viewer__prev" type="button" aria-label="Previous picture">${icon('prev')}</button><button class="viewer__next" type="button" aria-label="Next picture">${icon('next')}</button><button class="viewer__close" type="button" aria-label="Close">${icon('close')}</button></div>`,
});

const portrait = about.portrait
  ? img(about.portrait, 'Portrait of Chukka Emmanuel', '')
  : `<div class="portrait__empty"><svg viewBox="0 0 300 400" aria-hidden="true" preserveAspectRatio="xMidYMax slice"><circle cx="150" cy="158" r="58"/><path d="M28 400c0-84 52-142 122-142s122 58 122 142z"/></svg><span>Portrait coming soon</span></div>`;
const strip = hidden => `<ul class="strip__set"${hidden ? ' aria-hidden="true"' : ''}>${about.photos.map(p => `<li>${img(p.image, hidden ? '' : p.alt)}</li>`).join('')}</ul>`;
page({
  out: 'about/index.html', id: 'about', title: `About | ${site.name}`, description: about.intro, scripts: ['about'],
  body: `<main id="main" class="about">
<section class="about__top"><div class="about__copy"><h1>About me</h1><p class="about__intro">${esc(about.intro)}</p>${about.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}
${site.cv ? `<a class="btn" href="${esc(site.cv)}" download>Download CV${icon('down')}</a>` : `<button class="btn" type="button" data-soon="My CV is coming soon">Download CV${icon('down')}</button>`}
${socials()}</div><div class="portrait">${portrait}</div></section>
<section class="strip" aria-label="Photos from my days"><div class="strip__track">${strip()}${strip(true)}</div></section>
</main>`,
});

if (existsSync('work')) rmSync('work', { recursive: true });
cases.forEach((p, i) => {
  const next = [1, 2].map(k => cases[(i + k) % cases.length]);
  const parts = [['About the project', p.about], ['My approach', p.approach], ['Outcome', p.outcome]];
  page({
    out: `work/${p.slug}/index.html`, id: 'case', title: `${p.title} | ${site.name}`, description: p.headline, image: p.poster, nav: caseNav(p), scripts: ['project'],
    body: `<main id="main" class="case" style="--brand:${esc(p.color)}">
<header class="case__head"><h1>${esc(p.headline)}</h1><a class="btn" href="${esc(p.live)}" target="_blank" rel="noopener">Live site${icon('arrow')}</a></header>
<div class="case__body"><div class="case__side"><div class="notes">${parts.map(([t, x], k) => `<section class="note${k ? '' : ' is-on'}"><h2><button type="button"><i class="mark"></i>${t}</button></h2><div class="note__text"><p>${esc(x)}</p></div></section>`).join('')}</div></div>
<div class="tiles"><div class="tile tile--screens"><div class="screens">${film(p, true)}</div></div>
${p.images.map(s => `<div class="tile">${img(s, `${p.title} design detail`)}</div>`).join('\n')}</div></div>
<section class="next" aria-label="More projects">${next.map(n => `<article class="card">${media(n)}<div class="card__row"><h3><a href="../${n.slug}/">${esc(n.title)}</a></h3>${live(n)}</div><p>${esc(n.summary)}</p></article>`).join('')}</section>
</main>`,
  });
});
console.log(`Built ${3 + cases.length} pages.`);
