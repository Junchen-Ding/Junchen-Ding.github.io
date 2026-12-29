const root = document.documentElement;
const themeButton = document.querySelector(".theme");
const bar = document.querySelector(".bar");
const toTop = document.querySelector(".to-top");
const nav = document.querySelector("nav");
const navLinks = [...nav.querySelectorAll("a")];
const sections = navLinks.map(link => document.querySelector(link.hash));

// A clicked link stays highlighted until the reader scrolls on their own.
let picked = null;

// Height of the mouse in the window, or null when there is none.
let mouseY = null;

// Where the reader is in the menu: 1 is the second link, 1.5 is halfway from
// there to the third.
let place = 0;

// Mouse position along the menu, or null when it is elsewhere, and how far
// each link is magnified.
let menuX = null;
const magnified = new Map();

function setTheme(theme) {
  root.dataset.theme = theme;
  const next = theme === "dark" ? "light" : "dark";
  themeButton.setAttribute("aria-label", `Switch to ${next} theme`);
}

themeButton.addEventListener("click", () => {
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  setTheme(theme);
  try {
    sessionStorage.setItem("theme", theme);
  } catch (e) {
    // Storage may be blocked; the switch still works for this visit.
  }
});

function onScroll() {
  toTop.classList.toggle("show", scrollY > 200);

  // The menu goes by the height where a clicked section comes to rest.
  const rest = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  place = picked ? sections.indexOf(picked) : placeAt(rest + 1);
  const current = sections[Math.round(place)];
  navLinks.forEach((link, i) => {
    if (sections[i] === current) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
  moveUnderline();

  // Dividers respond to the mouse, otherwise to a line where people read.
  const overPage = mouseY !== null && mouseY >= bar.offsetHeight;
  if (!overPage && picked) {
    sections.forEach(section => setNear(section, section === picked ? 1 : 0));
  } else {
    blendDividers(overPage ? mouseY : innerHeight * 0.35);
  }
}

// Ease in and out between 0 and 1.
function smooth(t) {
  return t * t * (3 - 2 * t);
}

function placeAt(y) {
  const tops = sections.map(section => section.getBoundingClientRect().top);
  const i = Math.max(tops.filter(top => top <= y).length - 1, 0);
  if (i === tops.length - 1) return i;
  const share = (y - tops[i]) / (tops[i + 1] - tops[i]);
  return i + smooth(Math.min(Math.max(share, 0), 1));
}

// Put the menu underline below the mouse, or else where the reader is. In
// between two links it takes a width and height in between.
function moveUnderline() {
  const spots = navLinks.map(link => {
    const {move, scale} = magnified.get(link) || {move: 0, scale: 1};
    return {
      centre: link.offsetLeft + link.offsetWidth / 2 + move,
      bottom: link.offsetTop + (link.offsetHeight * (1 + scale)) / 2,
      width: link.offsetWidth * scale
    };
  });
  let at = place;
  if (menuX !== null) {
    const next = spots.findIndex(spot => spot.centre >= menuX);
    if (next === -1) at = spots.length - 1;
    else if (next === 0) at = 0;
    else {
      const before = spots[next - 1].centre;
      at = next - 1 + (menuX - before) / (spots[next].centre - before);
    }
  }
  const from = spots[Math.floor(at)];
  const to = spots[Math.ceil(at)];
  const mix = key => from[key] + (to[key] - from[key]) * (at % 1);
  const width = mix("width");
  nav.style.setProperty("--line-x", `${mix("centre") - width / 2}px`);
  nav.style.setProperty("--line-y", `${mix("bottom")}px`);
  nav.style.setProperty("--line-width", `${width}px`);
}

function setNear(section, near) {
  section.style.setProperty("--near", near.toFixed(3));
}

// Hand over gradually from the divider above y to the one below it. Both are
// at one half in the middle of the section.
function blendDividers(y) {
  const tops = sections.map(section => section.getBoundingClientRect().top);
  sections.forEach((section, i) => {
    const before = i > 0 ? tops[i - 1] : -Infinity;
    const after = i < tops.length - 1 ? tops[i + 1] : Infinity;
    const share =
      y < tops[i]
        ? (y - before) / (tops[i] - before)
        : (after - y) / (after - tops[i]);
    const near = Number.isNaN(share) ? 1 : Math.min(Math.max(share, 0), 1);
    setNear(section, smooth(near));
  });
}

navLinks.forEach((link, i) => {
  link.addEventListener("click", () => {
    picked = sections[i];
    onScroll();
  });
});
["wheel", "touchmove", "keydown", "pointerdown"].forEach(type => {
  addEventListener(type, () => (picked = null), {passive: true});
});
toTop.addEventListener("click", () => (picked = null));

setTheme(root.dataset.theme);

// Follow the device when it switches, for example at sunset.
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", event => {
  setTheme(event.matches ? "dark" : "light");
  try {
    sessionStorage.removeItem("theme");
  } catch (e) {
    // Nothing was stored.
  }
});
addEventListener("pointermove", event => {
  mouseY = event.pointerType === "mouse" ? event.clientY : null;
  onScroll();
});
root.addEventListener("pointerleave", () => {
  mouseY = null;
  onScroll();
});
addEventListener("scroll", onScroll, {passive: true});
addEventListener("resize", onScroll);
onScroll();

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// Dock-style magnification: links grow towards the pointer and push their
// neighbours aside, keeping the spot under the pointer still.
function dock(container, growth, reach) {
  const links = [...container.querySelectorAll("a")];

  container.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || reducedMotion.matches) return;
    const x = event.clientX - container.getBoundingClientRect().left;
    const start =
      links[0].offsetParent === container ? 0 : container.offsetLeft;
    const items = links.map(link => {
      const left = link.offsetLeft - start;
      const width = link.offsetWidth;
      const distance = Math.min(Math.abs(x - left - width / 2) / reach, 1);
      const scale = 1 + (growth * (1 + Math.cos(Math.PI * distance))) / 2;
      const passed = Math.min(Math.max((x - left) / width, 0), 1);
      return {scale, extra: width * (scale - 1), passed};
    });
    let shift = -items.reduce((sum, item) => sum + item.extra * item.passed, 0);
    container.classList.add("magnify");
    items.forEach(({scale, extra}, i) => {
      const move = shift + extra / 2;
      links[i].style.transform = `translateX(${move}px) scale(${scale})`;
      magnified.set(links[i], {move, scale});
      shift += extra;
    });
  });

  container.addEventListener("pointerleave", () => {
    container.classList.remove("magnify");
    links.forEach(link => {
      link.style.transform = "";
      magnified.delete(link);
    });
  });
}

dock(nav, 0.4, 120);
dock(document.querySelector(".links"), 0.5, 100);

// These run after the ones in dock(), once the links know their new size.
nav.addEventListener("pointermove", event => {
  if (event.pointerType !== "mouse") return;
  menuX = event.clientX - nav.getBoundingClientRect().left;
  moveUnderline();
});
nav.addEventListener("pointerleave", () => {
  menuX = null;
  moveUnderline();
});

// Start in place, slide from then on, and refit when the font arrives
// or the menu changes shape.
nav.getBoundingClientRect();
nav.classList.add("slide");
if (document.fonts) document.fonts.ready.then(moveUnderline);
if ("ResizeObserver" in window) {
  new ResizeObserver(moveUnderline).observe(nav);
}

// Slide each divider in the first time its section comes into view.
if ("IntersectionObserver" in window && !reducedMotion.matches) {
  root.classList.add("animate");
  const observer = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("seen");
        observer.unobserve(entry.target);
      });
    },
    {rootMargin: "0px 0px -5% 0px"}
  );
  sections.forEach(section => observer.observe(section));

  // The envelope is drawn anew each time the address comes into view.
  const email = document.querySelector(".email");
  new IntersectionObserver(entries => {
    const latest = entries[entries.length - 1];
    email.classList.toggle("here", latest.isIntersecting);
  }).observe(email);
}
