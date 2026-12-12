// Original isometric package drawing. All geometry is CPU-renderable SVG.
export function packageArt() {
  const gold = '#ffb543', ice = '#56d9ec';
  const repeat = (n, fn) => Array.from({ length:n }, (_,i) => fn(i)).join('');
  // Project a square in the board plane. Keep copper, substrate and die on
  // distinct layers so the sidewalls, contacts and fillets remain visible.
  const plane = (y, content) => `<g transform="matrix(1.15 .49 -1.15 .49 386 ${y})">${content}</g>`;
  const square = (r,fill,stroke,sw=1,rx=6) =>
    `<rect x="${-r}" y="${-r}" width="${2*r}" height="${2*r}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
  const sides = (r,y,depth,left,right) => {
    const x=1.15*(2*r-4), h=.49*(2*r-4);
    return `<g transform="translate(386 ${y})">
      <path d="M${-x} 0 L0 ${h} V${h+depth} L${-x} ${depth}Z" fill="${left}"/>
      <path d="M0 ${h} L${x} 0 V${depth} L0 ${h+depth}Z" fill="${right}"/>
      <path d="M${-x} ${depth} l${x} ${h} ${x} ${-h}" fill="none" stroke="#10161a" stroke-width="1.5"/>
    </g>`;
  };
  const perSide = fn => repeat(4,s => `<g transform="rotate(${s*90})">${fn(s)}</g>`);
  const traces = perSide(side => repeat(22,i => {
    const y=i*7-74, bend=99+((i*13+side*19)%78), d=(i<11?-1:1)*(28+(i*3)%64);
    const stop=bend+Math.abs(d)+18+((i*67+side*11)%175);
    const c = (i+side*3)%9===0 ? ice : (i+side)%6===0 ? gold : '#374955';
    const route=`M76 ${y} H${bend} l${Math.abs(d)} ${d} H${stop}`;
    return `<path d="${route}" stroke="${c}" fill="none" stroke-width="${c===gold?1.4:.8}" opacity="${c===gold?.93:.7}"/>
      <circle cx="${stop}" cy="${y+d}" r="${c===gold?3:1.7}" fill="#10161c" stroke="${c}" stroke-width="1"/>
      ${c === gold || c === ice ? `<path d="${route}" stroke="${c}" stroke-width="4" fill="none" filter="url(#bloom)" opacity=".5"/>` : ''}`;
  }));
  const pads = perSide(s => repeat(18,i => {
    const x=-69+i*8;
    return `<g transform="translate(${x} 75)">
       <rect width="4" height="17" rx="1" fill="url(#pin)" stroke="#06090d" stroke-width="1"/>
       <rect y="13" width="4" height="2" rx="1" fill="${(i+s)%3===0?'#ffe3a8':'#ba7833'}"/>
       <rect y="20" width="3.6" height="3.6" fill="#71848c" opacity=".6"/>
    </g>`;
  }));
  const components = perSide(s => repeat(12, i => {
    const x=-155 + i*23, y=111+((i*29+s*31)%72);
    return `<g transform="translate(${x} ${y})">
      <rect x="-1" y="-1" width="17" height="11" fill="#090f14" stroke="#364652" rx="1"/>
      <rect width="15" height="7" fill="url(#steel)"/>
      <rect x="3" width="9" height="7" fill="#1c2932"/>
      <path d="M2 9h11" stroke="#040608" stroke-width="2"/>
    </g>`;
  }));
  return `<svg viewBox="0 0 740 240" aria-hidden="true" class="board-art" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="pin" x2="0" y2="1"><stop stop-color="#684019"/><stop offset=".45" stop-color="#ffb447"/><stop offset=".7" stop-color="#794c1b"/><stop offset="1" stop-color="#c5884c"/></linearGradient>
      <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#c8d2d5"/><stop offset=".45" stop-color="#75838d"/><stop offset="1" stop-color="#35434b"/></linearGradient>
      <linearGradient id="top" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#36434c"/><stop offset=".33" stop-color="#1d252d"/><stop offset=".8" stop-color="#10161e"/><stop offset="1" stop-color="#29343d"/></linearGradient>
      <linearGradient id="bevel" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#c5d4da"/><stop offset=".5" stop-color="#44505c"/><stop offset=".81" stop-color="#75818a"/><stop offset="1" stop-color="#d1af76"/></linearGradient>
      <radialGradient id="copper"><stop stop-color="#f4a12e" stop-opacity=".33"/><stop offset="1" stop-color="#f4a12e" stop-opacity="0"/></radialGradient>
      <filter id="bloom" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
      <pattern id="microgrid" width="16" height="16" patternUnits="userSpaceOnUse">
        <path d="M16 0H0V16" fill="none" stroke="#516571" stroke-width=".55" opacity=".28"/>
        <circle r=".9" fill="#7b8d97" opacity=".65"/>
      </pattern>
      <pattern id="die" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M3 0H0V3" stroke="#8ba4af" opacity=".09" stroke-width=".5" fill="none"/></pattern>
    </defs>
    ${plane(151, square(490,'url(#microgrid)','none') + traces + components)}
    <ellipse cx="386" cy="159" rx="248" ry="96" fill="url(#copper)"/>
    ${sides(86,140,8,'#302b23','#18212a')}
    ${plane(140,square(86,'#182129','#8c7351',1.7)+square(83,'none','#38444d')+pads)}
    ${sides(73,126,12,'#202934','#0a1017')}
    ${plane(126,square(73,'#151b21','#626d72')+square(69,'none','#c58031',2))}
    ${plane(123,square(72,'none',gold,4)).replace('<g ','<g filter="url(#bloom)" ')}
    ${plane(122,square(72,'none','#ffb33e',2.2))}
    ${sides(71,105,16,'#303942','#11151b')}
    ${plane(105,square(71,'url(#bevel)','#75828d',.75)+square(69,'url(#top)','#191f25',1)+square(66,'url(#die)','#39434c',.85)+
       `<circle cx="-58" cy="57" r="3" fill="#0a1115" stroke="#778186"/>
        <path d="M-48 -46h18m-18 4h12m64 86h18" stroke="#8595a1" stroke-width="1.6"/>
        <g transform="translate(0 -24)" fill="none" stroke="${gold}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M11 -7 0 -13 -12 -6 V7 L0 14 11 8 M6 -3 0 -6 -5 -3 V3 L0 6 6 3 M6 0H18"/>
        </g>
        <text text-anchor="middle" y="16" font-size="24" font-family="Space, sans-serif" font-weight="700" fill="#eef4f6" letter-spacing="-.6">Cyphal<tspan fill="${gold}">QNX</tspan></text>
        <text text-anchor="middle" y="33" font-size="8.5" font-family="Mono, monospace" fill="#b8c4ce" letter-spacing="2.6">SDP 8.0</text>`)}
    <g stroke="#7d909a" opacity=".55" fill="none" stroke-width=".9">
      <path d="M166 37h12m-6-6v12m435 166h12m-6-6v12M110 173h12m-6-6v12M631 40h12m-6-6v12"/>
    </g>
  </svg>`;
}
