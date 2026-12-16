const byId = id => document.getElementById(id);
const puzzles = [
  { sizes: [6, 7, 8], count: 56, width: 149, height: 56, area: 149, file: "tiles.csv" },
  { sizes: [9, 10, 11, 12, 13, 14], count: 48, width: 48, height: 811, area: 811, file: "tiles-9-14.csv" }
];
const map = byId("map");
const row = byId("row");
const sets = byId("sets");
const dimensions = byId("dimensions");
let active, selected;

async function read(puzzle) {
  const { width, height, file, sizes, count } = puzzle;
  const response = await fetch(file);
  if (!response.ok) throw new Error(file);
  const lines = (await response.text()).trim().split(/\r?\n/);
  const occupied = new Uint8Array(width * height);
  if (lines.shift() !== "x,y,side") throw new Error(file);
  const tiles = lines.map(line => {
    const [x, y, side] = line.split(",").map(Number);
    if (!Number.isInteger(x) || !Number.isInteger(y) || !sizes.includes(side)
        || x < 0 || y < 0 || x + side > width || y + side > height) throw new Error(file);
    for (let j = y; j < y + side; j++) {
      for (let i = x; i < x + side; i++) {
        if (occupied[j * width + i]++) throw new Error(file);
      }
    }
    return { x, y, side };
  });
  if (occupied.includes(0) || sizes.some(s => tiles.filter(t => t.side === s).length !== count)) {
    throw new Error(file);
  }
  puzzle.tiles = tiles;
}

function shape(name, attributes) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, value] of Object.entries(attributes)) element.setAttribute(k, value);
  return element;
}

// The tall tiling has full-width seams at 251 and 536. Fold only at those seams.
function position(y) {
  const strip = y < 251 ? 0 : y < 536 ? 1 : 2;
  return [y - [0, 251, 536][strip], strip * 53];
}

function highlight(size) {
  selected = size;
  for (const button of byId("legend").children) {
    button.setAttribute("aria-pressed", Number(button.dataset.side) === size);
  }
  for (const square of map.querySelectorAll("g")) {
    square.classList.toggle("dim", size !== 0 && Number(square.dataset.side) !== size);
  }
  byId("total").textContent = size
    ? `${active.count} squares of side ${size}`
    : `${active.count} sets · ${active.tiles.length} squares`;
}

function inspect() {
  const y = Number(row.value) - 1;
  const [offset, top] = position(y);
  const path = active === puzzles[0] ? `M0 ${y + 0.5}h149` : `M${offset + 0.5} ${top}v48`;
  for (const line of map.querySelectorAll("path")) line.setAttribute("d", path);
  byId("row-number").textContent = `${y+1} / ${active.height}`;
  const sizes = active.tiles.filter(t => y >= t.y && y < t.y + t.side)
    .sort((a, b) => a.x - b.x).map(t => t.side);
  const groups = [];
  for (const size of sizes) {
    if (groups.at(-1)?.size === size) groups.at(-1).times++;
    else groups.push({ size, times: 1 });
  }
  const terms = groups.map(({ size, times }) => times > 1 ? `${times} × ${size}` : size);
  byId("sum").textContent = `${sizes.length} tiles · ${terms.join(" + ")} = ${active.width}`;
}

function draw() {
  const { width, height, sizes, tiles } = active;
  const tall = active === puzzles[1];
  map.replaceChildren();
  map.setAttribute("viewBox", tall ? "0 0 285 154" : "0 0 149 56");
  map.setAttribute("aria-label", `${width} by ${height} rectangle covered by ${tiles.length} squares. ${active.count} of each size.`);
  map.classList.toggle("tall", tall);
  for (const tile of tiles) {
    const { x, y, side } = tile;
    const [offset, top] = position(y);
    const group = shape("g", { "data-side": side, transform: tall
      ? `translate(${offset} ${top+x})` : `translate(${x} ${y})` });
    const text = shape("text", { x: side/2, y: side/2 });
    text.textContent = side;
    const title = shape("title", {});
    title.textContent = `${side} × ${side} at (${x}, ${y})`;
    group.append(title, shape("rect", { width: side, height: side }), text);
    map.append(group);
  }
  map.append(shape("path", { class: "edge" }), shape("path", { class: "scanline" }));
  byId("shape").textContent = `${width} × ${height}`;
  byId("caption").textContent = tall
    ? "The rectangle runs left to right in three strips. Join the ends in reading order."
    : "Select a square or a side length to highlight every copy.";
  const legend = byId("legend");
  legend.replaceChildren();
  for (const side of [0, ...sizes]) {
    const button = document.createElement("button");
    button.textContent = side || "All";
    button.dataset.side = side;
    button.setAttribute("aria-label", side ? `Highlight side ${side}` : "Show all sizes");
    legend.append(button);
  }
  row.max = height;
  row.value = tall ? 301 : 24;
  highlight(0);
  inspect();
}

function reasonSix(w, h) {
  if (w < 6) return "Even the smallest square is wider than this rectangle.";
  if (h % 2 && w % 7) {
    const short = Math.floor(w/7);
    return `The first color covers ${(short+1)*h} cells and the seventh covers ${short*h}. One count is odd and the other even. Each square adds either an even number of cells to every color or an odd number to every color. The two counts can never differ in parity.`;
  }
  if (w === 24) return "Only four sixes or three eights can fill a row of 24. There is no row in which a seven fits.";
  const min = Math.ceil(w/8), max = Math.floor(w/6);
  const average = 21*w/149;
  const bound = min > average ? `at least ${min}` : `at most ${max}`;
  return `The average must be ${21*w}/149, about ${average.toFixed(3)} tiles per row. But a row of width ${w} needs ${bound} ${(min > average ? min : max) === 1 ? "tile" : "tiles"}.`;
}

function reasonNine(w) {
  if (w < 9) return "Even the smallest square is wider than this rectangle.";
  if (w === 27 || w === 28) return `No row of width ${w} can include an eleven. That leaves ${w-11} units, too much for one square and too little for two.`;
  if (w < 36 || w > 42) {
    const count = Math.floor(69*w/811);
    const min = 9*(count+1), max = 14*count;
    const limit = w < min ? `A row of ${count+1} needs at least ${min} units.` : `${count === 1 ? "One tile" : count + " tiles"} can cover at most ${max} units.`;
    return `The average is about ${(69*w/811).toFixed(3)} tiles per row. Some rows need at most ${count} and others at least ${count+1}. ${limit}`;
  }
  const four = 69*w - 3*811;
  const three = 811 - four;
  if (w === 36) return "Exactly 51 rows need four nines. Only those rows can have a nine starting nine units from the left. Each such tile contributes nine rows. 51 is not divisible by nine.";
  if (w < 39) {
    const n = 40-w;
    return `Each of ${four} four-tile rows needs at least ${n} nines. That takes ${n*four} crossings. The ${w} nines supply only ${9*w}.`;
  }
  if (w === 39) return "Four elevens span 44. To reach 39 each four-tile row needs at least five units of savings. A nine saves two, a ten saves one. The 258 rows need 1,290 units and the available tiles save only 1,092.";
  if (w === 40) return "Three twelves span 36. To reach 40 each three-tile row needs at least four extra units from thirteens and fourteens. The 484 rows need 1,936 extra units and these tiles supply only 1,640.";
  const n = w-39;
  return `Each of ${three} three-tile rows requires at least ${n} fourteens. That takes ${n*three} crossings. The ${w} fourteens supply only ${14*w}.`;
}

function test() {
  const w = Number(dimensions.value);
  const h = active.area * sets.value / w;
  const six = active === puzzles[0];
  const diagram = byId("demonstration");
  diagram.replaceChildren();
  if (six) {
    for (let i = 0; i < w; i++) diagram.append(document.createElement("i"));
  } else {
    for (let n = 1; n <= 5; n++) {
      const item = document.createElement("span");
      item.textContent = `${9*n}–${14*n}`;
      item.classList.toggle("fits", 9*n <= w && 14*n >= w);
      diagram.append(item);
    }
  }
  byId("diagram-key").textContent = six ? "Column colors · Cycle of seven" : "Width ranges for one to five tiles, in order";
  byId("reason").textContent = six ? reasonSix(w, h) : reasonNine(w);
}

function listShapes() {
  const k = Number(sets.value);
  byId("quantity").textContent = `${k} · ${k*active.sizes.length} squares`;
  dimensions.replaceChildren();
  for (let j = 1; j <= k; j++) {
    if (k % j === 0) dimensions.add(new Option(`${k/j} × ${j*active.area}`, k/j));
  }
  test();
}

function choose(id) {
  active = puzzles[id];
  const six = id === 0;
  for (const button of document.querySelectorAll("[data-puzzle]")) {
    button.setAttribute("aria-pressed", Number(button.dataset.puzzle) === id);
  }
  draw();
  byId("case").textContent = six ? "Sizes 6–8" : "Sizes 9–14";
  byId("rule").textContent = six
    ? "A set covers 149 unit cells. Since 149 is prime, one side must be a multiple of 149. Take that as the height and color the columns in a repeating cycle of seven."
    : "Each set covers 811 cells. Since 811 is prime, the height can be taken as a multiple of 811. How many tiles would each row need?";
  byId("proof-link").href = six ? "#six" : "#nine";
  byId("six").open = six;
  byId("nine").open = !six;
  sets.max = active.count - 1;
  sets.value = six ? 55 : 37;
  listShapes();
}

function pick(event) {
  const tile = event.target.closest("[data-side]");
  if (!tile) return;
  const size = Number(tile.dataset.side);
  highlight(size === selected ? 0 : size);
}

Promise.all(puzzles.map(read)).then(() => {
  for (const button of document.querySelectorAll("[data-puzzle]")) {
    button.addEventListener("click", () => choose(Number(button.dataset.puzzle)));
  }
  map.addEventListener("click", pick);
  byId("legend").addEventListener("click", pick);
  byId("proof-link").addEventListener("click", e => {
    document.querySelector(e.currentTarget.hash).open = true;
  });
  row.addEventListener("input", inspect);
  sets.addEventListener("input", listShapes);
  dimensions.addEventListener("change", test);
  choose(0);
  byId("status").hidden = true;
  byId("explorer").hidden = false;
  byId("test").hidden = false;
}).catch(() => {
  byId("status").textContent = "The tilings could not be verified. The proofs and coordinate files are available below.";
});
