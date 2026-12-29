const root = document.documentElement;
const themeButton = document.querySelector(".theme");
const toTop = document.querySelector(".to-top");
const navLinks = [...document.querySelectorAll("nav a")];
const sections = navLinks.map(link => document.querySelector(link.hash));

// A clicked link stays highlighted until the reader scrolls on their own,
// even when the page is too short to bring its section to the top.
let picked = null;

function setTheme(theme) {
  root.dataset.theme = theme;
  const next = theme === "dark" ? "light" : "dark";
  themeButton.setAttribute("aria-label", `Switch to ${next} theme`);
}

themeButton.addEventListener("click", () => {
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  setTheme(theme);
  try {
    localStorage.setItem("theme", theme);
  } catch (e) {
    // Storage may be blocked; the switch still works for this visit.
  }
});

function onScroll() {
  toTop.classList.toggle("show", scrollY > 200);

  // The section crossing the reading line is the current one. The line sits
  // at 35% of the window and slides to the bottom as the page runs out, so
  // the short last sections get their turn too.
  const max = root.scrollHeight - innerHeight;
  const slide = Math.min(max, innerHeight * 0.65);
  const progress = max > 0 ? Math.max(0, 1 - (max - scrollY) / slide) : 0;
  const line = innerHeight * (0.35 + 0.65 * progress);
  const reached = sections.filter(
    section => section.getBoundingClientRect().top <= line
  );
  const current = picked || reached.pop();
  navLinks.forEach((link, i) => {
    if (sections[i] === current) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
    sections[i].classList.toggle("current", sections[i] === current);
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
      shift += extra;
    });
  });

  container.addEventListener("pointerleave", () => {
    container.classList.remove("magnify");
    links.forEach(link => (link.style.transform = ""));
  });
}

dock(document.querySelector("nav"), 0.4, 120);
dock(document.querySelector(".links"), 0.5, 100);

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
}
