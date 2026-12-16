(() => {
  const panel = document.querySelector('#paired');
  const sites = JSON.parse(document.querySelector('#pair-data').textContent);
  const site = panel.querySelector('#site');
  const budget = panel.querySelector('#budget');
  const count = new Intl.NumberFormat('en-US').format;
  const percent = ratio => (100 * ratio).toFixed(1) + '%';

  function compare() {
    const row = sites[site.value][budget.value];
    const original = row.both + row.forward_only;
    const reversed = row.both + row.method_only;
    const neither = row.annotations - original - row.method_only;
    panel.style.setProperty('--both', 100 * row.both / original + '%');
    panel.style.setProperty('--added', 100 * row.method_only / original + '%');
    panel.querySelector('#original-total').textContent = count(original);
    panel.querySelector('#reverse-total').textContent = count(reversed);
    panel.querySelector('#shared').textContent = count(row.both);
    panel.querySelector('#lost').textContent = count(row.forward_only);
    panel.querySelector('#gained').textContent = count(row.method_only);
    panel.querySelector('#pair-summary').value =
      'The reversed list reached ' + percent(reversed / original) +
      ' as many marks and kept ' + percent(row.both / original) + ' of the original matches.';
    panel.querySelector('#pair-context').textContent =
      'Each list had ' + count(row.selected) + ' clips, with ' + count(row.shared_clips) +
      ' in common. Of ' + count(row.annotations) + ' marks, ' + count(neither) + ' appeared in neither list.';
  }

  panel.querySelector('.filters').addEventListener('change', compare);
  compare();
  panel.querySelector('.filters').hidden = false;
  panel.querySelector('#default-plot').hidden = true;
})();

(() => {
  const duration = 2.25;
  const padding = .3;
  const trace = document.querySelector('.trace');
  const needle = trace.querySelector('.needle');
  const play = document.querySelector('#play');
  const reverse = document.querySelector('#reverse');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let audio, source, frame;

  function pulse(rate, pitch) {
    const samples = new Float32Array(Math.round(rate * duration));
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const edge = Math.min(i, samples.length - 1 - i) / (samples.length - 1);
      const envelope = edge < .25 ? (1 - Math.cos(4 * Math.PI * edge)) / 2 : 1;
      samples[i] = envelope * Math.cos(2 * Math.PI * pitch * (30 * t - 7.5 * t * t / duration));
    }
    return samples;
  }

  function spectrum(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const samples = pulse(100, 1);
    const { width, height } = canvas;
    const image = ctx.createImageData(width, height);
    const colors = [
      [0, 0, 0, 0], [62, 124, 101, 24], [65, 143, 125, 45], [64, 149, 134, 83],
      [56, 149, 129, 128], [37, 132, 118, 175], [20, 108, 99, 215], [12, 86, 85, 235],
      [8, 63, 66, 255], [206, 147, 70, 255], [255, 207, 123, 255]
    ];
    // A sliding 600 ms Hann window, zero beyond the ends of the pulse.
    const windows = Array.from({ length: width }, (_, x) => {
      const center = 100 * ((duration + 2 * padding) * (x + .5) / width - padding);
      const start = Math.ceil(center) - 30;
      return Float32Array.from({ length: 60 }, (_, j) =>
        (samples[start + j] || 0) * (.5 + .5 * Math.cos(Math.PI * (start + j - center) / 30)));
    });
    for (let y = 0; y < height; y++) {
      const frequency = 35 - 25 * (y + .5) / height;
      const angle = 2 * Math.PI * frequency / 100;
      const cos = Float32Array.from({ length: 60 }, (_, i) => Math.cos(angle * i));
      const sin = Float32Array.from({ length: 60 }, (_, i) => Math.sin(angle * i));
      for (let x = 0; x < width; x++) {
        const window = windows[x];
        let re = 0, im = 0;
        for (let i = 0; i < window.length; i++) {
          re += window[i] * cos[i];
          im += window[i] * sin[i];
        }
        const db = 10 * Math.log10((re * re + im * im) / 225);
        const band = db > -.75 ? 10 : db > -2 ? 9 : Math.max(0, Math.floor(9 + db / 6));
        const index = 4 * (y * width + x);
        image.data.set(colors[band], index);
        if (db > -48 && db < -4) {
          const contour = db / 3;
          image.data[index + 3] *= Math.min(1, .43 + Math.abs(contour - Math.round(contour)) * 4.3);
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    trace.querySelector('#slope').remove();
  }

  function stop() {
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = null;
    }
    cancelAnimationFrame(frame);
    needle.hidden = true;
    play.classList.remove('playing');
    play.textContent = 'Play pulse';
  }

  function direction() {
    stop();
    trace.classList.toggle('reversed', reverse.checked);
    document.querySelector('#direction-note').textContent = reverse.checked
      ? 'A synthetic pulse rises from 15 to 30 Hz over 2.25 seconds.'
      : 'A synthetic pulse falls from 30 to 15 Hz over 2.25 seconds.';
  }

  function follow(start) {
    const progress = Math.min(1, (audio.currentTime - start) / duration);
    const fraction = reverse.checked ? 1 - progress : progress;
    needle.style.left = 100 * (padding + duration * progress) / (duration + 2 * padding) + '%';
    needle.style.setProperty('--pitch', 20 + 60 * fraction + '%');
    needle.hidden = false;
    if (progress < 1 && !motion.matches) frame = requestAnimationFrame(() => follow(start));
  }

  async function listen() {
    if (source) return stop();
    play.disabled = true;
    const error = document.querySelector('#audio-error');
    error.textContent = '';
    try {
      audio ??= new AudioContext();
      await audio.resume();
      const samples = pulse(audio.sampleRate, 12);
      const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
      buffer.copyToChannel(reverse.checked ? samples.reverse() : samples, 0);
      const gain = audio.createGain();
      gain.gain.value = .1;
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(gain).connect(audio.destination);
      source.onended = stop;
      const start = audio.currentTime;
      source.start(start);
      play.classList.add('playing');
      play.textContent = 'Stop';
      if (!motion.matches) follow(start);
    } catch {
      source?.disconnect();
      source = null;
      stop();
      error.textContent = 'Playback is unavailable in this browser.';
    } finally {
      play.disabled = false;
    }
  }

  document.querySelector('#sweep fieldset').addEventListener('change', direction);
  window.addEventListener('pagehide', stop);
  play.addEventListener('click', listen);
  direction();
  document.querySelector('.player').hidden = false;
  play.hidden = !window.AudioContext;
  document.querySelector('#playback').hidden = play.hidden;
  spectrum(trace.querySelector('canvas'));
})();
