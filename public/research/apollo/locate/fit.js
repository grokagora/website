const rad = Math.PI / 180;
const radius = 1737.4;

export function decode(sky, packet) {
  if (sky.length !== packet.length) throw new RangeError('Unexpected packet length');
  return sky.map(({date, base, terms}, i) => ({
    date, base, terms, time: packet[i] ? base + (packet[i]-128)*30 : null
  }));
}

function predict([lat,lon], terms) {
  const x = Math.cos(lat)*Math.cos(lon)-1;
  const y = Math.cos(lat)*Math.sin(lon);
  const z = Math.sin(lat);
  const basis = [1,x,y,z,x*x,x*y,x*z,y*y,y*z,z*z];
  return basis.reduce((sum, v, i) => sum + v*terms[i], 0);
}

export function distance([a,b],[c,d]) {
  const chord = Math.sin((c-a)*rad/2)**2 + Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;
  return 2*radius*Math.asin(Math.sqrt(Math.min(1, chord)));
}

export function fit(events, correction, omitted = '') {
  const used = events.filter(e => e.time !== null && e.date !== omitted);
  if (used.length < 4) throw new Error('Need four recorded times');
  let lat = 0, lon = 0;
  const h = 1e-5;
  for (let k = 0; k < 25; k++) {
    let aa = 0, ab = 0, bb = 0, ax = 0, bx = 0;
    for (const {time, terms} of used) {
      const error = time - correction - predict([lat,lon], terms);
      const a = (predict([lat+h,lon], terms) - predict([lat-h,lon], terms))/(2*h);
      const b = (predict([lat,lon+h], terms) - predict([lat,lon-h], terms))/(2*h);
      aa += a*a;
      ab += a*b;
      bb += b*b;
      ax += a*error;
      bx += b*error;
    }
    const det = aa*bb - ab*ab;
    if (det <= 0) throw new Error('No unique update');
    const dLat = (bb*ax - ab*bx)/det;
    const dLon = (aa*bx - ab*ax)/det;
    lat += dLat;
    lon += dLon;
    if (Math.hypot(dLat, dLon) < 1e-8) return [lat/rad, lon/rad];
  }
  throw new Error('Fit did not converge');
}

export function sensitivity(readings, correction) {
  const sites = Object.keys(readings);
  const dates = readings[sites[0]]
    .filter(({date}) => sites.every(s => readings[s].some(e => e.date === date && e.time !== null)))
    .map(e => e.date);
  const estimates = new Map();
  for (const date of ['', ...dates]) {
    estimates.set(date, Object.fromEntries(sites.map(s => [s, fit(readings[s], correction, date)])));
  }
  return estimates;
}
