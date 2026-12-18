import {decode, distance, sensitivity} from './fit.js?v=453a80a9';

const $ = id => document.getElementById(id);
const rad = Math.PI/180;
const gold = '#ffcb78';
const cream = '#fff8eb';
const ink = '#103f3d';
const sites = ['12', '15'];
const dates = new Intl.DateTimeFormat('en-GB', {dateStyle: 'medium', timeZone: 'UTC'});
const day = d => dates.format(new Date(d));
const clock = seconds => new Date(seconds*1000).toISOString().slice(11,19);
const position = ([a,b]) => Math.abs(a).toFixed(2)+'°'+(a < 0 ? 'S' : 'N')+'  '+Math.abs(b).toFixed(2)+'°'+(b < 0 ? 'W' : 'E');
let source, pixels, selected = '12', stations, signals, readings, packets, corrected, raw;
const maps = new Map();
const comparisons = [];

function project([lat,lon], [a,b]) {
  const phi = lat*rad, dx = (lon-b)*rad;
  return [Math.cos(phi)*Math.sin(dx),
    Math.sin(phi)*Math.cos(a*rad) - Math.cos(phi)*Math.cos(dx)*Math.sin(a*rad)];
}

function surface(id, center, r) {
  const canvas = $(id), ctx = canvas.getContext('2d');
  const {width:w, height:h} = canvas;
  const key = id + center.join();
  if (!maps.has(key)) {
    const layer = ctx.createImageData(w,h);
    const sin = Math.sin(center[0]*rad), cos = Math.cos(center[0]*rad);
    for (let j = 0; j < h; j++) {
      const y = (h/2-j)/r;
      for (let i = 0; i < w; i++) {
        const x = (i-w/2)/r;
        const s = 1 - x*x - y*y;
        if (s < 0) continue;
        const z = Math.sqrt(s);
        const lat = Math.asin(sin*z + cos*y);
        const lon = center[1]*rad + Math.atan2(x, cos*z - sin*y);
        const u = Math.floor((1.5 + lon/(2*Math.PI))%1*source.width);
        const v = Math.min(source.height-1,Math.floor((.5 - lat/Math.PI)*source.height));
        const p = 4*(v*source.width + u);
        const shade = Math.min(1, Math.max(0, ((pixels[p]+pixels[p+1]+pixels[p+2])/3 - 50)/154));
        const light = shade*(.45+.55*z);
        const q = 4*(j*w+i);
        layer.data[q] = 9+121*light;
        layer.data[q+1] = 39+112*light;
        layer.data[q+2] = 39+98*light;
        layer.data[q+3] = 255;
      }
    }
    maps.set(key, layer);
  }
  ctx.putImageData(maps.get(key),0,0);
  const point = loc => {
    const [x,y] = project(loc,center);
    return [w/2+x*r, h/2-y*r];
  };
  return {ctx, point};
}

function circle(ctx,x,y,r) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
}

function mark(ctx, guess, truth, size) {
  const [x,y] = guess;
  ctx.lineWidth = 3;
  ctx.strokeStyle = ink;
  ctx.fillStyle = cream;
  circle(ctx,...truth,size*.62);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x-size,y); ctx.lineTo(x+size,y);
  ctx.moveTo(x,y-size); ctx.lineTo(x,y+size);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 5;
  ctx.stroke();
}

function globe(estimates) {
  const {ctx,point} = surface('moon',[0,0],483);
  for (const s of sites) {
    const left = s === '12';
    const truth = point(stations[s]);
    const guess = point(estimates[s]);
    const [x,y] = guess;
    const edge = left ? 195 : 1005;
    const line = left ? 880 : 126;
    ctx.beginPath();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.5;
    ctx.moveTo(x,y);
    ctx.lineTo(left ? 285 : 900,line);
    ctx.lineTo(edge,line);
    ctx.stroke();
    ctx.fillStyle = cream;
    ctx.fillStyle = ink;
    ctx.font = '500 29px "Plex Mono",monospace';
    ctx.textAlign = left ? 'left' : 'right';
    const pad = left ? 18 : 1182;
    ctx.fillText('APOLLO '+s,pad,line-11);
    ctx.font = '400 42px Newsreader,serif';
    ctx.fillText(Math.round(distance(stations[s],estimates[s]))+' km',pad,line+40);
    mark(ctx,guess,truth,13);
  }
}

function detail(fitted) {
  const center = stations[selected];
  const r = 2950;
  const {ctx,point} = surface('detail',center,r);
  ctx.save();
  ctx.strokeStyle = cream;
  ctx.lineWidth = 3;
  ctx.setLineDash([9,10]);
  circle(ctx,520,380,r*Math.sin(100/1737.4));
  ctx.stroke();
  const guess = point(fitted);
  ctx.beginPath();
  ctx.moveTo(520,380);
  ctx.lineTo(...guess);
  ctx.stroke();
  ctx.setLineDash([]);
  mark(ctx,guess,[520,380],22);
  ctx.fillStyle = cream;
  ctx.font = '500 26px "Plex Mono",monospace';
  ctx.fillRect(40,693,r*100/1737.4,4);
  ctx.fillText('100 km',40,732);
  ctx.fillText('N ↑',938,60);
  ctx.restore();
}

function buildComparison() {
  for (const date of corrected.keys()) {
    const row = $('omissions').insertRow();
    const header = document.createElement('th');
    header.scope = 'row';
    row.append(header);
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'omission';
    radio.value = date;
    const text = date ? day(date) : 'Use all five';
    radio.setAttribute('aria-label', date ? 'Omit '+text : text);
    radio.onchange = () => {
      $('omit').value = date;
      update();
    };
    label.append(radio, text);
    header.append(label);
    if (date) $('omit').add(new Option(text,date));
    comparisons.push({radio, cells: sites.map(() => row.insertCell())});
  }
}

function update() {
  const omit = $('omit').value;
  const fits = $('adjust').checked ? corrected : raw;
  $('compare-adjust').checked = $('adjust').checked;
  for (const {radio, cells} of comparisons) {
    radio.checked = radio.value === omit;
    const estimates = fits.get(radio.value);
    sites.forEach((s,i) => {
      const km = distance(estimates[s], stations[s]);
      cells[i].textContent = Math.round(km)+' km';
      cells[i].style.setProperty('--km', km);
    });
  }
  const estimates = fits.get(omit);
  const fitted = estimates[selected];
  const actual = stations[selected];
  const error = s => Math.round(distance(estimates[s], stations[s]))+' km';
  $('error').textContent = error(selected);
  $('distances').textContent = 'Map of Apollo '+selected+'. Distance from each known site. '+
    sites.map(s => 'Apollo '+s+', '+error(s)).join('. ')+'.';
  $('truth').textContent = position(actual);
  $('estimate').textContent = position(fitted);
  const cells = readings[selected].map(({date,time},i) => {
    const tag = document.createElement('span');
    tag.textContent = packets[selected][i].toString(16).padStart(2,'0').toUpperCase();
    tag.title = day(date)+' · '+(time === null ? 'missing' : clock(time)+' UT');
    tag.classList.toggle('excluded', !time || date === omit);
    return tag;
  });
  $('packet').replaceChildren(...cells);
  detail(fitted);
}

function median(values) {
  const data = values.filter(v=>v !== null).sort((a,b)=>a-b);
  return (data[(data.length-1)>>1]+data[data.length>>1])/2;
}

function traces(i) {
  const {date,base} = readings['12'][i];
  const fmt = t => clock(t).slice(0,5);
  const labels = Array.from({length:7},(_,k)=>`<text x="${44+112*k}" y="318" text-anchor="middle">${fmt(base+(k-3)*3600)}</text>`);
  const marks = sites.map((s,k) => {
    const bins = signals[s][date], top = 43+148*k;
    const scale = median([...bins.slice(0,180),...bins.slice(540)]);
    const {time} = readings[s][i];
    let path = '', next = 'M';
    for (let j=180; j<540; j++) {
      if (bins[j] === null) {next='M'; continue;}
      const x = 44+112*(j-179.5)/60;
      const y = top+92-92*Math.min(1.16,bins[j]/scale);
      path += next+x.toFixed(2)+' '+y.toFixed(2);
      next = 'L';
    }
    const mid = 380+112*(time-base)/3600;
    return `<g><text x="44" y="${top-24}">APOLLO ${s}</text>
      <text x="716" y="${top-24}" text-anchor="end">${time ? clock(time)+' UT' : 'Excluded'}</text>
      <path d="M44 ${top+82.8}h672" stroke="#769386" stroke-dasharray="4 5"/>
      <path d="${path}" fill="none" stroke="${k ? '#946529' : ink}" stroke-width="2.7"/>
      ${time ? '<path stroke="#b67338" stroke-width="2" d="M'+mid+' '+top+'v97"/>' : ''}</g>`;
  });
  $('chart').innerHTML = labels.join('')+marks.join('');
  const [a,b] = sites.map(s=>readings[s][i].time);
  $('reading').textContent = day(date)+' · '+(a ? 'The dark interval at Apollo 15 was centered '+(b-a)/60+' minutes later than at Apollo 12.' : 'The gap cuts through the eclipse. Neither station supplies a usable time.');
  Array.from($('dates').children).forEach((el,k)=>el.setAttribute('aria-pressed',i===k));
}

async function load(file) {
  const response = await fetch(file);
  if (!response.ok) throw new Error('Unavailable file '+file);
  return response;
}

async function start() {
  const sky = await (await load('sky.json')).json();
  const packet = new Uint8Array(await (await load('times.bin')).arrayBuffer());
  if (packet.length !== 12 || sky.length !== 6) throw new Error('Missing measurements');
  packets = {'12': packet.slice(0,6), '15': packet.slice(6)};
  readings = Object.fromEntries(sites.map(s => [s,decode(sky,packets[s])]));
  corrected = sensitivity(readings,60);
  raw = sensitivity(readings,0);
  stations = await (await load('sites.json')).json();
  signals = await (await load('signals.json')).json();
  source = new Image();
  source.src = '../lroc_color_2k.jpg';
  await Promise.all([source.decode(), document.fonts.ready]);
  const buffer = document.createElement('canvas');
  buffer.width = source.width;
  buffer.height = source.height;
  const ctx = buffer.getContext('2d');
  ctx.drawImage(source,0,0);
  pixels = ctx.getImageData(0,0,source.width,source.height).data;
  globe(corrected.get(''));
  buildComparison();
  for (const btn of document.querySelectorAll('[data-site]')) {
    btn.onclick = () => {
      selected = btn.dataset.site;
      for (const other of document.querySelectorAll('[data-site]')) other.setAttribute('aria-pressed',other===btn);
      update();
    };
  }
  readings['12'].forEach(({date}, i) => {
    const button = document.createElement('button');
    button.textContent = day(date);
    button.onclick = () => traces(i);
    $('dates').append(button);
  });
  $('omit').onchange = $('adjust').onchange = update;
  $('compare-adjust').onchange = () => {
    $('adjust').checked = $('compare-adjust').checked;
    update();
  };
  $('reset').onclick = () => {
    $('omit').value = '';
    $('adjust').checked = true;
    update();
  };
  $('reset').click();
  traces(2);
  $('status').textContent = '';
  $('lab').hidden = false;
  if (location.hash === '#sensitivity') {
    $('sensitivity').scrollIntoView();
    if (document.activeElement === document.body) $('sensitivity').focus({preventScroll:true});
  }
}

start().catch(e => {
  $('status').textContent = 'Could not load the replay. The full calculations are in the report below.';
  console.error(e);
});
