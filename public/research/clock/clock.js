"use strict";

const canvas = document.querySelector("#signal");
const query = document.querySelector("#query");
const run = document.querySelector("#run");
const result = document.querySelector("#result");
const rankLabel = document.querySelector("#rank-label");
let patterns, answers, worker, ranks;

function plot() {
  const scale = window.devicePixelRatio || 1;
  const { width, height } = canvas.getBoundingClientRect();
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const row = height / 6;
  const step = width / 118;
  const pattern = patterns[query.value];
  for (let i = 0; i < pattern.length; i++) {
    const x = step * (i % 118);
    const y = row * (Math.floor(i / 118) + 1) - 5;
    if (i % 118 === 0) {
      ctx.fillStyle = "#b9ccc2";
      ctx.fillRect(0, y, width, 1);
    }
    if (ranks) {
      ctx.fillStyle = "#388479";
      ctx.fillRect(x, y, step * .78, -(row - 15) * ranks[i] / 1415);
    }
    if (pattern[i] === "1") {
      ctx.fillStyle = "#b17623";
      ctx.fillRect(x, y - row + 9, step * .82, ranks ? 5 : row - 9);
    }
  }
  rankLabel.hidden = !ranks;
  canvas.setAttribute("aria-label", query.selectedOptions[0].textContent +
    " across 59 minutes" + (ranks ? " with energy ranks for the winning alignment" : ""));
}

function selectPattern() {
  ranks = null;
  plot();
  result.textContent = "The search will compare this pattern with 788,004 possible matches.";
}

function describe(recording, shift) {
  const minutes = Math.floor(shift / 12);
  return "recording " + (recording + 1) + " at +" + minutes + "m " + (shift % 12) * 5 + "s";
}

function finish(message) {
  query.disabled = run.disabled = false;
  result.textContent = message;
  run.textContent = "Find the hour";
}

function fail() {
  worker?.terminate();
  worker = null;
  finish("Could not verify or search the recordings. Retry or use the Python replay below.");
}

function showMatch({ data }) {
  if (data.error) return fail();
  const { recording, shift, line, ties } = data;
  ranks = line;
  plot();
  const [source, offset] = answers[query.value];
  const winner = describe(recording, shift);
  const correct = recording === source && shift === offset;
  if (ties > 1) {
    finish(ties.toLocaleString("en") + " matches tied for first. Showing " + winner +
      ". The answer was " + describe(source, offset) + ".");
  } else if (correct) {
    finish("Exact match. The search found " + winner + ".");
  } else {
    finish("Miss. The search chose " + winner + ". The answer was " + describe(source, offset) + ".");
  }
}

function search() {
  query.disabled = run.disabled = true;
  run.textContent = "Searching…";
  result.textContent = "Comparing every recording and shift…";
  try {
    if (!worker) {
      worker = new Worker("search.js");
      worker.onmessage = showMatch;
      worker.onerror = fail;
    }
    worker.postMessage({ pattern: patterns[query.value] });
  } catch {
    fail();
  }
}

async function lines(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Missing file");
  return (await response.text()).trim().split(/\r?\n/);
}

async function init() {
  const [inputs, key] = await Promise.all([lines("patterns.txt"), lines("answers.csv")]);
  if (inputs.length !== 81 || key.length !== 82 ||
      inputs.some(p => !/^[01]{708}$/.test(p)) ||
      key.slice(1).some(row => !/^\d+,\d+$/.test(row))) throw new Error("Invalid data");
  patterns = inputs;
  answers = key.slice(1).map(row => row.split(",").map(Number));
  patterns.forEach((pattern, i) => {
    const count = pattern.split("1").length - 1;
    const label = String(i + 1).padStart(2, "0") + " · " + count + (count === 1 ? " mark" : " marks");
    query.add(new Option(label, i));
  });
  query.value = "1";
  canvas.hidden = document.querySelector(".controls").hidden = false;
  selectPattern();
  query.addEventListener("change", selectPattern);
  run.addEventListener("click", search);
  new ResizeObserver(plot).observe(canvas);
}

init().catch(() => {
  result.textContent = "The timing patterns could not load. Reload the page or use the Python replay below.";
});
