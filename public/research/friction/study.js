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
const filters = [...document.querySelectorAll('.filters select')]
const counts = document.querySelector('#counts')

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
  document.querySelector('#summary').textContent = perfect
    ? 'Both models cleared every case at all three grasp durations.'
    : model + ' friction reached ' + best + ' of ' + n + ' clean placements with a ' + duration + '-second grasp.'
}
for (const filter of filters) filter.addEventListener('change', compare)
compare()
