const shots = ['friction', 'robot'].map(name => document.getElementById(name))
const views = document.querySelectorAll('[data-view]')
const [illustration, robot] = shots
let active = illustration

function seek(video, time, play) {
  function ready() {
    if (active !== video) return
    video.currentTime = time
    if (play) video.play().catch(error => {
      if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') throw error
    })
  }
  if (video.readyState) ready()
  else video.addEventListener('loadedmetadata', ready, {once: true})
}

for (const button of views) {
  button.addEventListener('click', () => {
    const next = document.getElementById(button.dataset.view)
    if (next === active) return
    const {currentTime, paused, muted, volume} = active
    const captions = active.textTracks[0].mode
    active.pause()
    active.hidden = true
    active = next
    active.hidden = false
    active.volume = volume
    active.muted = muted
    active.textTracks[0].mode = captions
    for (const option of views) option.setAttribute('aria-pressed', option === button)
    seek(active, currentTime, !paused)
  })
}
document.querySelector('#contact').addEventListener('click', () => {
  active.pause()
  seek(active, 213 / 30, false)
  active.scrollIntoView({block: 'center'})
})

const data = JSON.parse(document.querySelector('#data').textContent)
const pads = JSON.parse(document.querySelector('#pad-counts').textContent)
const grip = document.querySelector('#compare .filters')
const evidence = document.querySelector('#evidence .filters')
const grasp = document.querySelector('#grasp')
const filters = [...grip.querySelectorAll('select')]
const counts = document.querySelector('#counts')
const summary = document.querySelector('#summary')
const stages = document.querySelector('#stages')
const stageTable = stages.closest('table')

function showStages() {
  const [mu, cap, reading] = filters.map(filter => filter.value)
  const n = reading === 'both' ? 192 : 96
  stageTable.caption.textContent = 'Runs out of ' + n + ' · ' + grasp.selectedOptions[0].textContent + ' grasp'
  const readings = reading === 'both' ? ['0', '5'] : [reading]
  for (const [column, cone] of ['pyramidal', 'elliptic'].entries()) {
    const key = [mu, cap, grasp.value, cone].join('/')
    const totals = [0, 0, 0]
    for (const height of readings) {
      const [endGrasp, endCrossing] = pads[key][height]
      totals[0] += endGrasp
      totals[1] += endCrossing
      totals[2] += data[key][height]
    }
    totals.forEach((value, row) => {
      stages.rows[row].cells[column + 1].textContent = value
    })
  }
}

function compare() {
  const [mu, cap, reading] = filters.map(filter => filter.value)
  const n = reading === 'both' ? 192 : 96
  document.querySelector('#scale').textContent = 'Clean placements out of ' + n
  counts.replaceChildren()
  const totals = [240, 320, 400].map(ms => {
    const row = counts.insertRow()
    const label = document.createElement('th')
    label.scope = 'row'
    label.textContent = (ms / 1000).toFixed(2) + ' s'
    row.append(label)
    return ['pyramidal', 'elliptic'].map(cone => {
      const pair = data[[mu, cap, ms, cone].join('/')]
      const value = reading === 'both' ? pair[0] + pair[5] : pair[reading]
      const cell = row.insertCell()
      cell.textContent = value
      const bar = document.createElement('div')
      bar.className = 'meter'
      bar.style.setProperty('--width', (100 * value / n) + '%')
      bar.append(document.createElement('i'))
      cell.append(bar)
      return value
    })
  })
  const best = Math.max(...totals.flat())
  const index = totals.findIndex(pair => pair.includes(best))
  const duration = ['0.24', '0.32', '0.40'][index]
  const model = totals[index][0] === best ? 'Pyramidal' : 'Elliptic'
  const perfect = totals.every(pair => pair.every(value => value === n))
  summary.textContent = perfect
    ? 'Both models cleared every case at all three grasp durations.'
    : model + ' friction reached ' + best + ' of ' + n + ' clean placements with a ' + duration + '-second grasp.'
}

// Keep both tables on the same settings, including visits directly to #evidence.
for (const filter of filters) {
  const label = filter.closest('label').cloneNode(true)
  const copy = label.querySelector('select')
  copy.id = 'stage-' + filter.id
  copy.value = filter.value
  evidence.insertBefore(label, grasp.closest('label'))
  for (const control of [filter, copy]) {
    control.addEventListener('change', () => {
      filter.value = copy.value = control.value
      compare()
      showStages()
    })
  }
}
// Announce only the results beside the active controls.
for (const group of [grip, evidence]) {
  group.addEventListener('focusin', () => {
    summary.setAttribute('aria-live', group === grip ? 'polite' : 'off')
    stageTable.setAttribute('aria-live', group === evidence ? 'polite' : 'off')
  })
}
grasp.addEventListener('change', showStages)
compare()
showStages()
grip.hidden = evidence.hidden = false

const matched = document.querySelector('#matched')
const pairs = JSON.parse(document.querySelector('#matched-counts').textContent)
const pairFilters = matched.querySelector('.filters')
const [model, duration, height] = pairFilters.querySelectorAll('select')

function showPairs() {
  const readings = height.value === 'both' ? ['0', '5'] : [height.value]
  const groups = readings.map(mm => pairs[[model.value, duration.value, mm].join('/')])
  const n = readings.length * 96
  const reading = height.value === 'both' ? 'Both readings' : height.selectedOptions[0].textContent
  const label = [n + ' pairs', model.selectedOptions[0].textContent, duration.selectedOptions[0].textContent, reading]
  matched.querySelector('caption').textContent = label.join(' · ')

  for (const row of matched.querySelectorAll('[data-outcome]')) {
    const key = row.dataset.outcome
    const values = [0, 1, 2, 3].map(i => groups.reduce((sum, group) => sum + group[key][i], 0))
    values.forEach((value, i) => { row.cells[i + 1].textContent = value })
    if (key === 'hit') {
      const [both, live, replay] = values
      matched.querySelector('output').textContent =
        'Within 5 cm · ' + (both + live) + ' live, ' + (both + replay) + ' on replay. ' +
        'In ' + (live + replay) + ' of ' + n + ' pairs, only one run reached the goal.'
    }
  }
}

pairFilters.addEventListener('change', showPairs)
document.querySelector('#pair-reset').addEventListener('click', () => {
  model.value = 'pyramidal'
  duration.value = 'long'
  height.value = 'both'
  showPairs()
})
showPairs()
pairFilters.hidden = false
