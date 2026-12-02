import './city-marks.css';

// Original city marks for the three WANCOM cities. Islamabad is the tent-roof
// mosque, Karachi the domed mausoleum, Rawalpindi the open-petal monument.
// Drawn for this portal. Not a copy of the reference pictures.
const ink = '#1b2420';

const marks = {
  Islamabad: IslamabadMark,
  Karachi: KarachiMark,
  Rawalpindi: RawalpindiMark,
};

export function isKnownCity(city) {
  return Object.prototype.hasOwnProperty.call(marks, city);
}

export function CityMark({ city, size = 22, plain = false }) {
  const Mark = marks[city];
  if (!Mark) return null;
  return <span className={plain ? 'city-mark city-mark-plain' : 'city-mark'} style={{ '--mark': `${size}px` }} aria-hidden="true"><Mark /></span>;
}

export function CityLabel({ city, size = 16 }) {
  if (!isKnownCity(city)) return city ?? null;
  return <span className="city-label"><CityMark city={city} size={size} />{city}</span>;
}

function Crescent({ x, y, s = 1 }) {
  const r = 2.5 * s;
  return <path fill={ink} stroke="none" fillRule="evenodd" d={`M${x - r} ${y} a${r} ${r} 0 1 1 ${r * 2} 0 a${r * 0.72} ${r * 0.82} 0 1 0 ${-r * 2} 0`} />;
}

function IslamabadMark() {
  const squares = [];
  for (const [y, count] of [[58, 5], [64, 7], [70, 9], [76, 11]]) {
    const start = 60 - ((count - 1) * 4.6) / 2;
    for (let i = 0; i < count; i += 1) {
      squares.push(<rect key={`${y}-${i}`} x={start + i * 4.6} y={y} width="2.5" height="2.5" fill={ink} stroke="none" />);
    }
  }
  const columns = [];
  for (let x = 8; x <= 110; x += 5.15) columns.push(<rect key={x} x={x} y="86" width="3.15" height="11" />);
  return <svg viewBox="0 0 120 102" fill="none" stroke={ink} strokeWidth="1.55" strokeLinejoin="miter">
    <path d="M6 20h7.2V84H6z" />
    <path d="M9.6 20V8" />
    <Crescent x={9.6} y={5.2} s={1.05} />
    <path d="M20 28h6.2V72H20z" />
    <path d="M23.1 28V17" />
    <Crescent x={23.1} y={14.2} s={0.92} />
    <path d="M93.8 28h6.2V72h-6.2z" />
    <path d="M96.9 28V17" />
    <Crescent x={96.9} y={14.2} s={0.92} />
    <path d="M106.8 20H114V84h-7.2z" />
    <path d="M110.4 20V8" />
    <Crescent x={110.4} y={5.2} s={1.05} />
    <path d="M16 84 L60 34 L104 84" />
    <path d="M32 84 L60 44 M88 84 L60 44" />
    <path d="M46 84 L60 54 M74 84 L60 54" />
    <path d="M60 38 V82" strokeDasharray="1.7 2.1" />
    <path d="M60 34 V24" />
    <Crescent x={60} y={28.5} s={1.05} />
    <g>{squares}</g>
    <path d="M7 86 H113" />
    <g>{columns}</g>
  </svg>;
}

function KarachiMark() {
  const arches = [0, 1, 2, 3].map((i) => {
    const x = 40 + i * 11;
    return <path key={i} d={`M${x} 40.5 V35.2 Q${x + 4.2} 30.6 ${x + 8.4} 35.2 V40.5 Z`} fill="#c5d0d8" stroke={ink} strokeWidth="1.2" />;
  });
  return <svg viewBox="0 0 120 102">
    <polygon points="8,84 112,84 103,98 17,98" fill="#aebbc6" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
    <polygon points="18,76 102,76 112,84 8,84" fill="#c3ced6" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
    <polygon points="24,76 24,44 58,39 58,78" fill="#fbfcfb" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
    <polygon points="58,39 96,44 96,76 58,78" fill="#e8efeb" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M32 73 V50 Q32 39 43 36.5 Q54 39 54 50 V73 Z" fill="#c5d0d8" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M38 73 V49.5 M43 73 V45 M48 73 V49.5" fill="none" stroke={ink} strokeWidth="1.15" />
    <path d="M68 73 V51 Q68 41 80 39 Q93 41 93 52 V73 Z" fill="#b7c4ce" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M75 73 V51 M80.5 73 V47 M86 73 V51" fill="none" stroke={ink} strokeWidth="1.15" />
    <path d="M36 36 A 24 20 0 0 1 84 36 Z" fill="#fbfcfb" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M38 36 H82 V46 H38 Z" fill="#fbfcfb" stroke={ink} strokeWidth="1.55" />
    {arches}
  </svg>;
}

function RawalpindiSide() {
  return <g>
    <path d="M14 26 C6 44 10 64 30 72 C18 58 16 42 28 32 C32 26 22 22 14 26 Z" fill="#f7f8f6" stroke={ink} strokeWidth="1.55" strokeLinejoin="round" />
    <path d="M34 22 C24 40 28 60 46 70 C36 56 34 40 44 30 C48 24 40 18 34 22 Z" fill="#f7f8f6" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M18 40 L28 58 M22 34 L34 56 M16 50 L26 64" fill="none" stroke={ink} strokeWidth="0.9" />
    <path d="M36 36 L44 56 M40 30 L48 52 M34 46 L42 62" fill="none" stroke={ink} strokeWidth="0.9" />
  </g>;
}

function RawalpindiMark() {
  const ticks = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => `M${60 + i * 7} 76 V83`).join(' ');
  return <svg viewBox="0 0 120 102">
    <polygon points="2,66 16,63 18,76 0,78" fill="#f7f8f6" stroke={ink} strokeWidth="1.35" strokeLinejoin="round" />
    <polygon points="118,66 104,63 102,76 120,78" fill="#f7f8f6" stroke={ink} strokeWidth="1.35" strokeLinejoin="round" />
    <ellipse cx="60" cy="78" rx="40" ry="10" fill="#f7f8f6" stroke={ink} strokeWidth="1.5" />
    <RawalpindiSide />
    <g transform="translate(120 0) scale(-1 1)"><RawalpindiSide /></g>
    <path d="M60 16 L47 70 H73 Z" fill="#f7f8f6" stroke={ink} strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M60 30 L53 66 H67 Z" fill="none" stroke={ink} strokeWidth="1.15" />
    <ellipse cx="60" cy="78" rx="24" ry="5.5" fill="none" stroke={ink} strokeWidth="1.15" />
    <path d={ticks} fill="none" stroke={ink} strokeWidth="1.1" />
  </svg>;
}
