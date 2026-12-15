(() => {
  const icons = {
    play: 'M6 4.5 19 12 6 19.5Z',
    pause: 'M8 5v14M16 5v14',
    captions: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM10.5 10a2.5 3 0 1 0 0 4M18 10a2.5 3 0 1 0 0 4',
    sound: 'M3 9h4l5-4v14l-5-4H3ZM15.5 9q3 3 0 6M18 6q6 6 0 12',
    muted: 'M3 9h4l5-4v14l-5-4H3ZM16 9l6 6M22 9l-6 6',
    expand: 'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
    shrink: 'M10 4v6H4M14 4v6h6M20 14h-6v6M10 20v-6H4',
  };
  const time = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

  function icon(button, name, label) {
    button.querySelector('path').setAttribute('d', icons[name]);
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  function progress(input, value) {
    input.value = value;
    input.style.setProperty('--played', value / input.max * 100 + '%');
  }

  function setup(video) {
    const poster = video.parentElement.querySelector('#play-video');
    const words = video.parentElement.querySelector('#words');
    const captions = video.querySelector('track[kind="captions"]')?.track;
    const player = document.createElement('div');
    player.className = 'ga-media';
    player.innerHTML = `
      <div class="ga-frame"></div>
      <div class="ga-controls" role="group" aria-label="Video controls">
        <input type="range" min="0" max="1" step="0.01" value="0" aria-label="Seek" disabled>
        <span class="ga-time"><span></span><span></span></span>
      </div>
      <div role="status"></div>`;
    const frame = player.querySelector('.ga-frame');
    const bar = player.querySelector('.ga-controls');
    const seek = bar.querySelector('input');
    const [elapsed, total] = bar.querySelectorAll('.ga-time span');
    const status = player.querySelector('[role="status"]');

    function button(action) {
      const control = document.createElement('button');
      control.type = 'button';
      control.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path/></svg>';
      control.onclick = action;
      bar.append(control);
      return control;
    }

    const sources = [...video.querySelectorAll('source')].filter(source => video.canPlayType(source.type));
    async function startReplay() {
      const current = sources.find(source => source.src === video.src);
      const order = current ? [current, ...sources.filter(source => source !== current)] : sources;
      status.textContent = '';
      for (const source of order) {
        // With only <source> children, play() can stay pending after every request fails.
        if (video.src !== source.src || video.error) video.src = source.src;
        const loading = setTimeout(() => { status.textContent = 'Loading replay…'; }, 600);
        let timer;
        try {
          await Promise.race([
            video.play(),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error('Replay timed out')), 8000);
            }),
          ]);
          return;
        } catch (error) {
          if (error.name === 'AbortError' && !video.error) return;
          video.pause();
          if (error.name === 'NotAllowedError') break;
        } finally {
          clearTimeout(timer);
          clearTimeout(loading);
          status.textContent = '';
        }
      }
      video.removeAttribute('src');
      video.load();
      playback();
      poster.hidden = false;
      status.textContent = 'The replay couldn’t load. Try Play again or download the MP4 below.';
    }

    function toggle() {
      if (!video.paused) return video.pause();
      if (poster) return startReplay();
      video.play().catch(error => {
        if (error.name !== 'AbortError') status.textContent = 'Playback failed. Try playing the video again.';
      });
    }

    const play = button(toggle);
    bar.prepend(play);
    function playback() {
      icon(play, video.paused ? 'play' : 'pause', video.paused ? 'Play video' : 'Pause video');
      if (!video.paused) {
        status.textContent = '';
        if (poster) poster.hidden = true;
      }
    }

    function position() {
      const length = Number.isFinite(video.duration) ? video.duration : 0;
      const current = time(video.currentTime);
      const duration = length ? ' / ' + time(length) : '';
      seek.disabled = !length;
      seek.max = length || 1;
      progress(seek, video.currentTime);
      if (elapsed.textContent === current && total.textContent === duration) return;
      elapsed.textContent = current;
      total.textContent = duration;
      seek.setAttribute('aria-valuetext', current + ' of ' + time(length));
    }

    seek.oninput = () => { video.currentTime = seek.valueAsNumber; };
    video.addEventListener('click', toggle);
    video.tabIndex = 0;
    video.setAttribute('aria-keyshortcuts', 'Space Enter ArrowLeft ArrowRight');
    player.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target !== video && event.target !== seek) return;
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) toggle();
      } else if (!seek.disabled && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        const step = event.key === 'ArrowLeft' ? -1 : 1;
        video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + step));
      }
    });
    for (const event of ['timeupdate', 'durationchange', 'seeking', 'emptied']) video.addEventListener(event, position);
    for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, playback);

    if (poster) {
      poster.hidden = false;
      poster.onclick = () => {
        play.focus({preventScroll:true});
        toggle();
      };
      video.addEventListener('ended', () => { poster.hidden = false; });
      video.addEventListener('seeking', () => { poster.hidden = true; });
    }
    if (captions) {
      const line = document.createElement('div');
      line.className = 'ga-caption';
      bar.after(line);
      const cc = button(() => { captions.mode = captions.mode === 'disabled' ? 'hidden' : 'disabled'; });
      icon(cc, 'captions', 'English captions');
      function update() {
        // Keep the illustration and its measurements clear of caption overlays.
        if (video.webkitDisplayingFullscreen) return;
        if (captions.mode === 'showing') captions.mode = 'hidden';
        line.hidden = captions.mode === 'disabled';
        line.textContent = Array.from(captions.activeCues || [], cue => cue.text).join(' ');
        cc.setAttribute('aria-pressed', String(!line.hidden));
      }
      video.addEventListener('webkitbeginfullscreen', () => {
        if (!line.hidden) captions.mode = 'showing';
      });
      video.addEventListener('webkitendfullscreen', update);
      captions.addEventListener('cuechange', update);
      video.textTracks.addEventListener('change', update);
      update();
    }
    if (words) {
      const mute = button(() => {
        if (!video.volume) video.volume = 1;
        video.muted = !video.muted;
      });
      const volume = document.createElement('input');
      volume.type = 'range';
      volume.className = 'ga-volume';
      volume.setAttribute('aria-label', 'Volume');
      volume.oninput = () => {
        video.volume = volume.valueAsNumber / 100;
        video.muted = !video.volume;
      };
      bar.append(volume);
      function sound() {
        const silent = video.muted || !video.volume;
        icon(mute, silent ? 'muted' : 'sound', silent ? 'Unmute' : 'Mute');
        progress(volume, silent ? 0 : video.volume * 100);
      }
      volume.max = 100;
      video.addEventListener('volumechange', sound);
      sound();
    }
    if (document.fullscreenEnabled || video.webkitEnterFullscreen) {
      const screen = button(async () => {
        try {
          if (document.fullscreenElement === player) await document.exitFullscreen();
          else if (document.fullscreenEnabled) await player.requestFullscreen();
          else video.webkitEnterFullscreen();
        } catch {
          status.textContent = 'Fullscreen is unavailable in this browser.';
        }
      });
      function fullscreen() {
        const active = document.fullscreenElement === player;
        icon(screen, active ? 'shrink' : 'expand', active ? 'Exit fullscreen' : 'Enter fullscreen');
      }
      document.addEventListener('fullscreenchange', fullscreen);
      fullscreen();
    }

    video.before(player);
    frame.append(video);
    if (poster) frame.append(poster);
    if (words) player.append(words);
    playback();
    position();
    video.controls = false;
  }

  document.querySelectorAll('video').forEach(setup);
})();
