// Pixel-art J that hops in the browser tab. Browsers that do not refresh tab
// icons (Safari) keep the static one from the page head.
(function () {
  const J = [
    "..XXXXXX",
    "..XXXXXX",
    "....XX..",
    "....XX..",
    "....XX..",
    "....XX..",
    "XX..XX..",
    "XX..XX..",
    "XXXXXX..",
    ".XXXX..."
  ];
  const SQUASHED = J.filter((row, i) => i !== 3 && i !== 4);
  const NAVY = "#1d2740";
  const CREAM = "#f4ead2";
  const SHADE = "#c79a3e";
  const GROUND = "#8593b0";

  // [height above ground, squashed, dust, milliseconds]
  const FRAMES = [
    [0, false, false, 1200],
    [0, true, false, 140],
    [2, false, false, 100],
    [3, false, false, 180],
    [2, false, false, 100],
    [0, true, true, 140],
    [0, false, false, 160],
    [1, false, false, 120]
  ];

  function draw([height, squashed, dust]) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d");
    const pixel = (x, y, color, w = 1, h = 1) => {
      context.fillStyle = color;
      context.fillRect(x * 2, y * 2, w * 2, h * 2);
    };
    pixel(1, 0, NAVY, 14, 16);
    pixel(0, 1, NAVY, 16, 14);
    pixel(2, 14, GROUND, 12);
    if (dust) {
      pixel(1, 12, GROUND);
      pixel(13, 12, GROUND);
      pixel(2, 13, GROUND);
      pixel(12, 13, GROUND);
    }
    const rows = squashed ? SQUASHED : J;
    const top = 14 - rows.length - height;
    rows.forEach((row, y) => {
      [...row].forEach((cell, x) => {
        if (cell !== "X") return;
        const lit = rows[y + 1] && rows[y + 1][x] === "X";
        pixel(x + 4, top + y, lit ? CREAM : SHADE);
      });
    });
    return canvas.toDataURL("image/png");
  }

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const images = FRAMES.map(draw);
  const icon = document.createElement("link");
  icon.rel = "icon";
  icon.type = "image/png";
  icon.href = images[0];
  document.querySelectorAll('link[rel="icon"]').forEach(link => link.remove());
  document.head.append(icon);

  let frame = 0;
  let timer;
  function play() {
    icon.href = images[frame];
    timer = setTimeout(play, FRAMES[frame][3]);
    frame = (frame + 1) % FRAMES.length;
  }
  document.addEventListener("visibilitychange", () => {
    clearTimeout(timer);
    frame = 0;
    if (document.hidden) icon.href = images[0];
    else play();
  });
  if (!document.hidden) play();
})();
