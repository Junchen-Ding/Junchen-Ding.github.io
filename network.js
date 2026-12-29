// World map of where my co-authors work, in the Contact section. It looks like
// a plain field of dots, but every dot knows its country: a click glides there,
// the dots multiply on the way, and the borders of countries and states fade in,
// all drawn alike. A pinch or the buttons zoom too, and it can be dragged.
//
// world.json is made from Natural Earth (public domain, naturalearthdata.com).

// Each city: longitude, latitude, number of co-authors there, and a small
// shift in pixels to part cities that would overlap. The first is home.
const cities = [
  [150.9, -34.4, 2, -2, 5],
  [151.2, -33.9, 8, 3, -2],
  [153.4, -28, 1, 0, 0],
  [103.8, 1.4, 5, 0, 0],
  [118.8, 32.1, 1, 0, 0],
  [116.4, 39.9, 1, 0, 0],
  [271.8, 40.1, 1, -3, 1],
  [273.1, 40.4, 1, 3, -1],
  [280, 40.4, 1, 0, 0]
];

(function () {
  const figure = document.querySelector(".network");
  const scale = 2.133;

  function add(parent, tag, attributes) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attributes).forEach(([k, v]) => element.setAttribute(k, v));
    return parent.appendChild(element);
  }
  function project(lon, lat) {
    return [(lon + 28) * scale, 6 + (74 - lat) * scale * 1.15];
  }

  const map = document.createElement("div");
  map.className = "map";
  figure.prepend(map);
  const canvas = map.appendChild(document.createElement("canvas"));
  const pen = canvas.getContext("2d");
  const svg = add(map, "svg", {
    role: "img",
    "aria-label": "World map with lines from Wollongong to co-authors abroad"
  });

  // Lines first, then cities, with home on top.
  const spots = cities.map(([lon, lat, people, dx, dy], i) => {
    const [x, y] = project(lon, lat);
    return {x, y, dx, dy, r: i === 0 ? 5 : 2 + Math.sqrt(people)};
  });
  const [home, ...others] = spots;
  others.forEach(spot => (spot.route = add(svg, "path", {class: "route"})));
  [...others, home].forEach(spot => (spot.dot = add(svg, "circle", {})));
  home.dot.setAttribute("class", "home");

  // The part in view: its middle on the map, and how many times enlarged.
  const full = {left: 8, width: 760, height: 330};
  const whole = {x: 388, y: 165, zoom: 1};
  const most = 9;
  let view = whole;
  let moving = 0;

  // The region a click went to, or 0.
  let focus = 0;

  function clamp(value, low, high) {
    return Math.min(Math.max(value, low), high);
  }

  // Keep a view within the zoom limits and the edges of the map.
  function fit({x, y, zoom: wanted}) {
    const zoom = clamp(wanted, 1, most);
    const halfWidth = full.width / zoom / 2;
    const halfHeight = full.height / zoom / 2;
    return {
      x: clamp(x, full.left + halfWidth, full.left + full.width - halfWidth),
      y: clamp(y, halfHeight, full.height - halfHeight),
      zoom
    };
  }

  function show(next) {
    view = fit(next);
    const {zoom} = view;
    const width = full.width / zoom;
    const height = full.height / zoom;
    const left = view.x - width / 2;
    const top = view.y - height / 2;

    // Marks grow far less than the map, so neighbouring cities part.
    const mark = zoom ** -0.8;
    svg.setAttribute("viewBox", `${left} ${top} ${width} ${height}`);
    svg.style.setProperty("--mark", mark);
    map.style.setProperty("--fade", `${Math.min(zoom - 1, 1) * 5}%`);
    map.classList.toggle("zoomed", zoom > 1);
    if (zoom === 1) focus = 0;
    spots.forEach(spot => {
      spot.cx = spot.x + spot.dx * mark;
      spot.cy = spot.y + spot.dy * mark;
      spot.dot.setAttribute("cx", spot.cx);
      spot.dot.setAttribute("cy", spot.cy);
      spot.dot.setAttribute("r", spot.r * mark);
    });
    others.forEach(({cx, cy, route}) => {
      // Bend each route upwards, more for longer ones.
      const lift = Math.hypot(cx - home.cx, cy - home.cy) * 0.28;
      const bend = `${(cx + home.cx) / 2} ${(cy + home.cy) / 2 - lift}`;
      route.setAttribute("d", `M${home.cx} ${home.cy}Q${bend} ${cx} ${cy}`);
    });
    zoomIn.disabled = zoom >= most;
    zoomOut.disabled = zoom <= 1;
    refine();
    draw();
  }

  function smooth(t) {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  // Land in three grids, each twice as fine as the one before. The finest also
  // holds the region of every cell; the coarser two are land where enough of
  // the cells below them are.
  const cell = {width: 0.5 * scale, height: (1.74 / 4) * scale * 1.15};
  const north = 6 - 0.87 * scale * 1.15;
  let levels = null;
  let regions = [];
  let borders = [];

  // How fine the dots are now: 0, 1 or 2 at rest, in between as they part.
  let grain = 0;
  let grainGoal = 0;
  let parting = 0;

  function unpack({cells, regions: frames, borders: lines}) {
    const columns = 720;
    const rows = 300;
    const fine = new Uint16Array(columns * rows);
    for (let i = 0, at = 0; i < cells.length; i += 4) {
      const length = parseInt(cells.slice(i + 2, i + 4), 36);
      fine.fill(parseInt(cells.slice(i, i + 2), 36), at, at + length);
      at += length;
    }
    levels = [4, 2, 1].map(size => {
      const level = {size, columns: columns / size, rows: rows / size};
      level.land = new Uint8Array(level.columns * level.rows);
      const count = new Uint8Array(level.land.length);
      fine.forEach((region, i) => {
        if (!region) return;
        const column = Math.floor((i % columns) / size);
        const row = Math.floor(i / columns / size);
        count[row * level.columns + column] += 1;
      });
      const enough = {4: 6, 2: 2, 1: 1}[size];
      count.forEach((n, i) => (level.land[i] = n >= enough ? 1 : 0));
      return level;
    });
    levels[2].region = fine;
    regions = frames;
    borders = bundle(lines);
  }

  // Sort the border lines into tiles, so only those in view are drawn.
  function bundle(lines) {
    const tiles = new Map();
    lines
      .split("M")
      .slice(1)
      .forEach(line => {
        const [x, y, ...steps] = line.match(/-?\d+/g).map(Number);
        const key = `${Math.floor(x / 1200)} ${Math.floor(y / 1200)}`;
        if (!tiles.has(key)) {
          const box = [Infinity, Infinity, -Infinity, -Infinity];
          tiles.set(key, {path: new Path2D(), box});
        }
        const {path, box} = tiles.get(key);
        let [px, py] = [x, y];
        path.moveTo(px, py);
        for (let i = 0; i <= steps.length; i += 2) {
          box[0] = Math.min(box[0], px / 20);
          box[1] = Math.min(box[1], py / 20);
          box[2] = Math.max(box[2], px / 20);
          box[3] = Math.max(box[3], py / 20);
          if (i === steps.length) break;
          px += steps[i];
          py += steps[i + 1];
          path.lineTo(px, py);
        }
      });
    return [...tiles.values()];
  }

  // Dots part each time the map has nearly doubled, so they look equally fine
  // throughout. That takes its own time and always ends on an even grid.
  function refine() {
    const goal = view.zoom > 3.7 ? 2 : view.zoom > 1.85 ? 1 : 0;
    if (goal === grainGoal) return;
    grainGoal = goal;
    cancelAnimationFrame(parting);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      grain = goal;
      return;
    }
    const from = grain;
    const start = performance.now();
    const duration = 700 + 400 * Math.abs(goal - from);
    function step(now) {
      const t = clamp((now - start) / duration, 0, 1);
      grain = t === 1 ? goal : from + (goal - from) * smooth(t);
      draw();
      if (t < 1) parting = requestAnimationFrame(step);
    }
    parting = requestAnimationFrame(step);
  }

  // Draw the land. While the map grows, each dot parts into four finer ones.
  function draw() {
    if (!levels || !canvas.width) return;
    const perUnit = (canvas.width / full.width) * view.zoom;
    const left = view.x - full.width / view.zoom / 2;
    const top = view.y - full.height / view.zoom / 2;
    const style = getComputedStyle(map);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);

    const from = grain > 1 ? 1 : 0;
    const share = grain - from;
    const coarse = levels[from];
    const finer = levels[from + 1];
    const {size} = finer;
    const width = cell.width * size;
    const height = cell.height * size;
    const radius = width * (0.28 - 0.05 * smooth((view.zoom - 1) / 4));

    const spot = (x, y, r) => {
      const px = (x - left) * perUnit;
      const py = (y - top) * perUnit;
      pen.moveTo(px + r * perUnit, py);
      pen.arc(px, py, r * perUnit, 0, 7);
    };
    // Rows and columns in view, with one coarse dot to spare.
    const first = Math.max(Math.floor(left / width / 2) - 1, 0);
    const last = Math.min(
      Math.ceil((left + full.width / view.zoom) / width / 2) + 1,
      coarse.columns
    );
    const upper = Math.max(Math.floor((top - north) / height / 2) - 1, 0);
    const lower = Math.min(
      Math.ceil((top - north + full.height / view.zoom) / height / 2) + 1,
      coarse.rows
    );
    pen.beginPath();
    for (let row = upper; row < lower; row++) {
      for (let column = first; column < last; column++) {
        const whole = coarse.land[row * coarse.columns + column];
        const x = (column * 2 + 1) * width;
        const y = north + (row * 2 + 1) * height;
        if (share === 0) {
          if (whole) spot(x, y, radius * 2);
          continue;
        }
        for (let part = 0; part < 4; part++) {
          const right = part % 2;
          const down = part >> 1;
          const at = (row * 2 + down) * finer.columns + column * 2 + right;
          const land = finer.land[at];
          if (!land && !whole) continue;
          const away = whole ? share : 1;
          // Shores fill in and thin out as the dots part.
          const r = (whole ? 2 * (1 - share) : 0) + (land ? share : 0);
          if (r < 0.02) continue;
          spot(
            x + (right - 0.5) * width * away,
            y + (down - 0.5) * height * away,
            r * radius
          );
        }
      }
    }
    pen.fillStyle = style.getPropertyValue("--land").trim();
    pen.fill();

    const shown = smooth((view.zoom - 1.8) / 1.4);
    if (shown > 0) {
      const unit = perUnit / 20;
      const thin = canvas.clientWidth < 500 ? 0.5 : 0.8;
      pen.setTransform(unit, 0, 0, unit, -left * perUnit, -top * perUnit);
      pen.globalAlpha = shown * 0.75;
      pen.strokeStyle = style.getPropertyValue("--rule-strong").trim();
      pen.lineWidth = ((canvas.width / canvas.clientWidth) * thin) / unit;
      pen.lineJoin = "round";
      const right = left + full.width / view.zoom;
      const bottom = top + full.height / view.zoom;
      borders.forEach(({path, box}) => {
        if (box[0] > right || box[2] < left) return;
        if (box[1] > bottom || box[3] < top) return;
        pen.stroke(path);
      });
      pen.globalAlpha = 1;
    }
  }

  // The region at a point of the map, or the nearest one within a few pixels.
  function regionAt(x, y) {
    if (!levels) return 0;
    const {region, columns, rows} = levels[2];
    const reach = (12 * full.width) / view.zoom / map.clientWidth;
    let best = 0;
    let nearest = reach;
    const column = Math.floor(x / cell.width);
    const row = Math.floor((y - north) / cell.height);
    const around = Math.ceil(reach / cell.width);
    for (let r = row - around; r <= row + around; r++) {
      for (let c = column - around; c <= column + around; c++) {
        if (r < 0 || c < 0 || r >= rows || c >= columns) continue;
        const found = region[r * columns + c];
        if (!found) continue;
        const away = Math.hypot(
          (c + 0.5) * cell.width - x,
          north + (r + 0.5) * cell.height - y
        );
        if (away < nearest) {
          nearest = away;
          best = found;
        }
      }
    }
    return best;
  }

  // Glide to a region so that it fills most of the map.
  function visit(region) {
    const [west, upper, east, lower] = regions[region - 1];
    const width = (east - west) * cell.width;
    const height = (lower - upper) * cell.height;
    const zoom = Math.min(full.width / width, full.height / height) / 1.25;
    glide({
      x: ((west + east) / 2) * cell.width,
      y: north + ((upper + lower) / 2) * cell.height,
      zoom: clamp(zoom, 2.4, 7)
    });
    focus = region;
  }

  // The view after zooming with the map point under (x, y) kept in place.
  function zoomedAt(from, zoom, x, y) {
    const to = clamp(zoom, 1, most);
    const share = from.zoom / to;
    return {
      x: x + (from.x - x) * share,
      y: y + (from.y - y) * share,
      zoom: to
    };
  }

  // The point of the map under a point of the window.
  function locate(clientX, clientY) {
    const box = svg.getBoundingClientRect();
    const perPixel = full.width / view.zoom / box.width;
    return [
      view.x + (clientX - box.left - box.width / 2) * perPixel,
      view.y + (clientY - box.top - box.height / 2) * perPixel
    ];
  }

  function stop() {
    cancelAnimationFrame(moving);
  }

  // Glide to another view the way a camera would: rise a little, travel and
  // settle (van Wijk and Nuij, "Smooth and efficient zooming and panning").
  function glide(next) {
    stop();
    const from = view;
    const to = fit(next);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(to);
      return;
    }
    const rho = 1.25;
    const w0 = full.width / from.zoom;
    const w1 = full.width / to.zoom;
    const way = Math.hypot(to.x - from.x, to.y - from.y);
    let length;
    let along;
    if (way < 0.01) {
      length = Math.log(w1 / w0) / rho;
      along = s => [0, w0 * Math.exp(rho * s)];
    } else {
      const bend = (w, sign) =>
        Math.asinh(
          -(w1 * w1 - w0 * w0 + sign * rho ** 4 * way * way) /
            (2 * w * rho * rho * way)
        );
      const r0 = bend(w0, 1);
      const r1 = bend(w1, -1);
      length = (r1 - r0) / rho;
      along = s => [
        ((w0 / (rho * rho)) *
          (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0))) /
          way,
        (w0 * Math.cosh(r0)) / Math.cosh(rho * s + r0)
      ];
    }
    const duration = clamp(1000 + Math.abs(length) * 750, 1300, 3000);
    const start = performance.now();
    function step(now) {
      const t = clamp((now - start) / duration, 0, 1);
      // Slow at both ends, with a long, soft landing.
      const eased = smooth(1 - (1 - t) ** 1.5);
      const [share, width] = along(eased * length);
      if (t === 1) {
        show(to);
        return;
      }
      show({
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
        zoom: full.width / width
      });
      moving = requestAnimationFrame(step);
    }
    moving = requestAnimationFrame(step);
  }

  function button(label, icon, onClick) {
    const element = document.createElement("button");
    element.type = "button";
    element.setAttribute("aria-label", label);
    const drawing = add(element, "svg", {
      viewBox: "0 0 24 24",
      "aria-hidden": "true"
    });
    add(drawing, "path", {d: icon});
    element.addEventListener("click", onClick);
    return figure.querySelector("figcaption").appendChild(element);
  }
  const zoomOut = button("Zoom out of the map", "M5 12h14", () => {
    glide(view.zoom < 2.5 ? whole : {...view, zoom: view.zoom / 2});
  });
  const zoomIn = button("Zoom in on the map", "M5 12h14M12 5v14", () => {
    // From the whole map, head for home.
    const region = view.zoom === 1 && regionAt(home.x, home.y);
    if (region) visit(region);
    else glide({...view, zoom: view.zoom * 1.8});
  });
  show(whole);

  function resize() {
    const sharp = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(map.clientWidth * sharp);
    canvas.height = Math.round(map.clientHeight * sharp);
    draw();
  }
  resize();
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(map);
  else addEventListener("resize", resize);
  new MutationObserver(draw).observe(document.documentElement, {
    attributeFilter: ["data-theme"]
  });
  fetch("world.json")
    .then(response => response.json())
    .then(world => {
      unpack(world);
      draw();
      map.classList.add("ready");
    })
    .catch(() => {
      // Without the land, the lines and cities remain.
    });

  // Fingers or the mouse button on the map, by pointer id.
  const held = new Map();
  let dragged = false;

  function middle() {
    const points = [...held.values()];
    const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
    const y = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    const spread =
      points.length > 1
        ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
        : 0;
    return {x, y, spread};
  }

  svg.addEventListener("pointerdown", event => {
    if (event.button !== 0 || held.size === 2) return;
    stop();
    if (held.size === 0) dragged = false;
    const {clientX: x, clientY: y} = event;
    held.set(event.pointerId, {x, y, startX: x, startY: y});
  });
  svg.addEventListener("pointermove", event => {
    const point = held.get(event.pointerId);
    if (!point) return;
    if (!dragged && held.size === 1) {
      const far = Math.hypot(
        event.clientX - point.startX,
        event.clientY - point.startY
      );
      if (far < 5) return;
    }
    dragged = true;
    const before = middle();
    const [x, y] = locate(before.x, before.y);
    point.x = event.clientX;
    point.y = event.clientY;
    const after = middle();
    if (view.zoom > 1) {
      svg.setPointerCapture(event.pointerId);
      map.classList.add("dragging");
    }
    const ratio = before.spread ? after.spread / before.spread : 1;
    show(zoomedAt(view, view.zoom * ratio, x, y));
    const [nowX, nowY] = locate(after.x, after.y);
    show({x: view.x + x - nowX, y: view.y + y - nowY, zoom: view.zoom});
  });
  function release(event) {
    held.delete(event.pointerId);
    if (held.size === 0) map.classList.remove("dragging");
  }
  addEventListener("pointerup", release);
  addEventListener("pointercancel", release);

  // A click or tap travels to the country there. The sea, or the same country
  // again, leads back to the whole map.
  svg.addEventListener("click", event => {
    if (dragged) return;
    const region = regionAt(...locate(event.clientX, event.clientY));
    if (region && region !== focus) visit(region);
    else if (view.zoom > 1) glide(whole);
  });

  // Two fingers on the map pinch it, rather than scroll the page.
  svg.addEventListener(
    "touchmove",
    event => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    },
    {passive: false}
  );

  // A trackpad pinch arrives as a wheel with Ctrl held, and as gestures in
  // Safari. Plain scrolling is left to the page.
  svg.addEventListener(
    "wheel",
    event => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      stop();
      const [x, y] = locate(event.clientX, event.clientY);
      const amount = clamp(event.deltaY, -50, 50);
      show(zoomedAt(view, view.zoom * Math.exp(-amount / 100), x, y));
    },
    {passive: false}
  );
  let pinchFrom = 1;
  svg.addEventListener("gesturestart", event => {
    event.preventDefault();
    stop();
    pinchFrom = view.zoom;
  });
  svg.addEventListener("gesturechange", event => {
    event.preventDefault();
    if (held.size > 0) return;
    const [x, y] = locate(event.clientX, event.clientY);
    show(zoomedAt(view, pinchFrom * event.scale, x, y));
  });
})();
