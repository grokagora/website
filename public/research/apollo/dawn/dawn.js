import { read } from "./reader.js";

const $ = selector => document.querySelector(selector);
const halfHour = 1800000;
const origin = Date.parse("1975-07-01T00:00:00Z");
const date = new Intl.DateTimeFormat("en-GB", {dateStyle: "medium", timeZone: "UTC"});
const clock = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC"
});

function duration(ms) {
  const m = Math.round(Math.abs(ms) / 60000);
  const hours = Math.floor(m / 60);
  return (hours ? hours + "h " : "") + m % 60 + "m";
}

function choose(group, index) {
  group.querySelectorAll("button").forEach(button => {
    button.setAttribute("aria-pressed", String(+button.value === index));
  });
}

function landscape({station, terrain}) {
  const {profile, crest_x_m, crest_y_m, radial_utc, first_light_utc} = terrain;
  const x = m => 36 + m * 503 / profile.at(-1)[0];
  const heights = profile.map(p => p[1]);
  const scale = 160 / (Math.max(...heights) - Math.min(...heights));
  const y = m => 249 - (m - Math.min(...heights)) * scale;
  const ground = profile.map(p => x(p[0]).toFixed(2) + "," + y(p[1]).toFixed(2)).join(" ");
  const a = x(crest_x_m);
  const b = y(crest_y_m);
  const base = y(0);
  const rise = (base - b) / (a - 36);
  const ray = base - 503 * rise;
  const first = Date.parse(first_light_utc);
  const wait = duration(first - Date.parse(radial_utc));
  const distance = (crest_x_m / 1000).toFixed(1);
  const drawing = $("#profile");
  drawing.setAttribute("aria-label", "Apollo " + station + ". The eastern ridge " + distance +
    " km away delays first light by " + wait + " after sunrise on a smooth Moon.");
  drawing.innerHTML = `
    <defs>
      <linearGradient id="stone" x2="0" y2="1">
        <stop stop-color="#487466"/><stop offset="1" stop-color="#103f3d"/>
      </linearGradient>
      <pattern id="hachure" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <path d="M0 0V4" stroke="#fff8eb" opacity=".19" stroke-width="1"/>
      </pattern>
      <clipPath id="crop"><rect x="36" y="12" width="503" height="274"/></clipPath>
    </defs>
    <g clip-path="url(#crop)">
      <g stroke="var(--hairline)" stroke-width=".72">
        <path d="M36 40H539 M36 110H539 M36 180H539 M36 250H539"/>
        <path d="M36 12V280 M162 12V280 M288 12V280 M414 12V280 M539 12V280"/>
      </g>
      <circle cx="${a}" cy="${b + 24}" r="77" fill="#eed8ac"/>
      <circle cx="${a}" cy="${b + 24}" r="45" fill="#ca7832"/>
      <polygon points="${ground} 539,286 36,286" fill="url(#stone)" />
      <polygon points="${ground} 539,286 36,286" fill="url(#hachure)" />
      <polyline points="${ground}" stroke="var(--ink)" stroke-width="1.5" fill="none" />
      <path d="M36 ${base}H540" stroke="#d7e4dc" stroke-dasharray="4 5" />
      <path d="M36 ${base}L539 ${ray}" stroke="#fff8eb" stroke-width="5"/>
      <path d="M36 ${base}L539 ${ray}" stroke="#ac5722" stroke-width="2"/>
      <path d="M${a} ${b}V286" stroke="#fff8eb" stroke-dasharray="4 4"/>
    </g>
    <circle cx="36" cy="${base}" r="6" fill="var(--ink)" stroke="var(--paper)" stroke-width="2"/>
    <circle cx="${a}" cy="${b}" r="6" fill="#ca7832" stroke="var(--paper)" stroke-width="2"/>
    <g class="profile-note">
      <text x="36" y="39">FIRST LIGHT</text>
      <text x="36" y="82" class="wait">+${wait}</text>
      <text x="36" y="314">Apollo ${station}</text>
      <text x="${a}" y="314" text-anchor="middle">${distance} km</text>
    </g>`;
  $("#ridge").textContent = date.format(first) + " · " + clock.format(first).slice(-8) + " UTC · Modeled first light above the eastern ridge. " +
    "Heights enlarged " + (scale / (x(1) - x(0))).toFixed(1) + "×. Sun shown for illustration.";
}

function morning(utc, peaks) {
  const instant = Date.parse(utc);
  const at = (instant - origin) / halfHour;
  const peak = peaks.reduce((a,b) => Math.abs(a-at) <= Math.abs(b-at) ? a : b);
  const error = origin + peak * halfHour - instant;
  const grade = Math.abs(error) <= 3600000 ? "hit" : Math.abs(error) <= 10800000 ? "near" : "miss";
  const delta = duration(error) + (error < 0 ? " early" : " late");
  return {instant, at, peak, error, grade, delta};
}

function chart(data, rule, event) {
  const canvas = $("#chart canvas");
  const ctx = canvas.getContext("2d");
  const {bits, mask} = data;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const center = Math.round(event.at);
  for (let j = 0; j < 192; j++) {
    const k = center - 96 + j;
    ctx.fillStyle = mask[k] ? (bits[k] ? "#103f3d" : "#cee0d4") : "#dea663";
    ctx.fillRect(j*10, 10, 8.6, 100);
    ctx.fillStyle = "#cee0d4";
    ctx.fillRect(j*10, 132, 8.6, 84);
    ctx.fillStyle = "#103f3d";
    ctx.globalAlpha = rule.mean[j];
    ctx.fillRect(j*10, 132, 8.6, 84);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = "#a74c18";
  ctx.fillRect(958 + (event.at - center) * 10, 0, 4, canvas.height);
  const x = 960 + (event.peak - center) * 10;
  ctx.fillStyle = "#592a0e";
  for (let i=0; i<canvas.height; i+=22) ctx.fillRect(x-2,i,4,13);
  canvas.setAttribute("aria-label", "Measured bits and expected morning pattern, " +
    date.format(event.instant) + ". Nearest prediction " + event.delta);
}

function explorer(stations, bytes) {
  const select = $("#date");
  const grid = $("#mornings");
  const buttons = $("#reader .sites");
  let index = 1;
  let month = 0;
  let tape;
  let events;

  function show(k) {
    month = k;
    choose(grid, k);
    select.value = String(k);
    const event = events[k];
    chart(tape, stations[index].rule, event);
    $("#residual").textContent = event.delta;
    $("#times").textContent = "Calculated sunrise " + clock.format(event.instant) +
      " UTC. Nearest prediction " + clock.format(origin + event.peak*halfHour) + " UTC.";
  }

  function run(i) {
    index = i;
    const site = stations[i];
    choose(buttons, i);
    tape = read(bytes, site.rule, i);
    if (tape.peaks.length !== 28 || !tape.peaks.every((peak,j) => peak === site.peaks[j])) {
      throw new Error("The browser and reference predictions disagree.");
    }
    events = site.truth.map(day => morning(day, tape.peaks));
    const hits = events.filter(e => e.grade === "hit").length;
    $("#result").textContent = hits + " of 28 within an hour";
    select.replaceChildren();
    grid.replaceChildren();
    events.forEach((event,k) => {
      const button = document.createElement("button");
      button.type = "button";
      button.value = k;
      button.title = date.format(event.instant) + " · " + event.delta;
      button.setAttribute("aria-label", button.title);
      button.textContent = k+1;
      button.className = event.grade;
      button.addEventListener("click", () => show(k));
      grid.append(button);
      select.add(new Option(date.format(event.instant), k));
    });
    show(month);
  }

  function selectStation(i) {
    choose($("#terrain .sites"), i);
    landscape(stations[i]);
    run(i);
  }
  document.querySelectorAll(".sites button").forEach(button => {
    button.addEventListener("click", () => selectStation(+button.value));
  });
  select.addEventListener("change", () => show(+select.value));
  selectStation(index);
  $("#playback").hidden = false;
  $("#loading").hidden = true;
}

async function setup() {
  const [a,b] = await Promise.all(["data.json","dawn.bin"].map(file => fetch(new URL(file,import.meta.url))));
  if (!a.ok || !b.ok) throw new Error("Unable to load recording");
  const {stations} = await a.json();
  explorer(stations, new Uint8Array(await b.arrayBuffer()));
}

setup().catch(error => {
  console.error(error);
  $("#loading").textContent = "Replay unavailable. See the saved rankings and the independent checker below.";
});

async function photograph() {
  const response = await fetch(new URL("sightlines.json", import.meta.url));
  if (!response.ok) throw new Error("Missing sightlines");
  const rays = await response.json();
  const control = $("#dawn-date");
  function position() {
    const ray = rays[control.valueAsNumber];
    $("#mark").setAttribute("transform", "translate(" + ray.x + " " + ray.y + ")");
    const label = date.format(Date.parse(ray.utc)) + " · " + ray.utc.slice(11,16) + " UTC";
    $("#exposure-time").textContent = label;
    control.setAttribute("aria-valuetext", label);
  }
  position();
  control.addEventListener("input", position);
}

photograph().catch(error => {
  console.error(error);
  $("#dawn-date").disabled = true;
  $("#exposure-time").textContent = "16 Jul 1975 · 14:12 UTC";
});
