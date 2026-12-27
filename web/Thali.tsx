import { useId } from 'react'

// A reusable, original place setting. Everything scales with the viewBox.
export function Thali() {
  const id = useId()
  const fill = (s: string) => 'url(#' + id + s + ')'
  return (
    <svg className="thali" viewBox="0 0 440 396" aria-hidden="true">
      <defs>
        <radialGradient id={id + 'rim'}>
          <stop offset=".75" stopColor="#c9dfcb" />
          <stop offset=".86" stopColor="#84ab97" />
          <stop offset=".89" stopColor="#418473" />
          <stop offset=".92" stopColor="#205647" />
          <stop offset="1" stopColor="#123e34" />
        </radialGradient>
        <linearGradient id={id + 'bread'} x2="1" y2="1">
          <stop stopColor="#f8cf73" />
          <stop offset=".45" stopColor="#ffdf9b" />
          <stop offset="1" stopColor="#d3842f" />
        </linearGradient>
        <pattern id={id + 'grain'} width="23" height="20" patternUnits="userSpaceOnUse">
          <path
            stroke="#e5c68b"
            strokeLinecap="round"
            strokeWidth="2.8"
            d="m1 4 5 2m3 7 5-4m5-7 1 4M3 18l2-3m13 0 4 3"
          />
        </pattern>
        <pattern id={id + 'dots'} width="39" height="43" patternUnits="userSpaceOnUse">
          <ellipse cx="9" cy="8" rx="6" ry="4" fill="#9e4727" />
          <circle cx="23" cy="27" r="4" fill="#c56b25" />
          <circle cx="17" cy="16" r="1.6" fill="#a15819" />
          <circle cx="5" cy="34" r="2.2" fill="#af5d1d" />
        </pattern>
        <g id={id + 'sprig'} fill="#32784c">
          <ellipse cx="2" cy="5" rx="5" ry="9" transform="rotate(-35)" />
          <ellipse cx="-6" cy="9" rx="6" ry="9" transform="rotate(30)" />
          <ellipse cy="16" rx="5" ry="8" fill="#509e50" />
        </g>
        <g id={id + 'naan'}>
          <path
            d="M-85 0Q-82-75-11-84Q62-93 85 0Z"
            fill={fill('bread')}
            stroke="#ac6225"
            strokeWidth="3"
          />
          <path d="M-82-2Q-78-79-9-81Q59-83 82-2Z" fill={fill('dots')} />
          <path d="M-78-5q91-10 157 0" stroke="#ffe7a8" strokeWidth="5" fill="none" />
        </g>
      </defs>
      <ellipse cx="218" cy="211" rx="176" ry="173" fill="#633417" opacity=".19" />
      <circle cx="214" cy="199" r="174" fill={fill('rim')} />
      <circle
        cx="214"
        cy="199"
        r="163"
        stroke="#d7dfba"
        strokeDasharray="2 7"
        strokeWidth="6"
        fill="none"
      />
      <g transform="translate(265 128) rotate(34)">
        <use href={'#' + id + 'naan'} />
        <use href={'#' + id + 'naan'} transform="translate(16 33) rotate(11)" />
        <use href={'#' + id + 'naan'} transform="translate(16 65) rotate(10)" />
      </g>
      <g transform="translate(294 248)">
        {[0, 40, 80, 120].map((a, i) => (
          <g key={i} transform={'rotate(' + a + ')'}>
            <circle cy="-28" r="32" fill="#82b64a" stroke="#3d843e" strokeWidth="3" />
            <circle cy="-28" r="26" fill="#e8efad" />
            <path
              d="M-12-32l8 16m11-21 5 9"
              stroke="#adce68"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </g>
        ))}
        {[0, 1, 2].map((i) => (
          <circle
            key={i}
            cx={i * 17 - 34}
            cy={i * 6 + 21}
            r="24"
            fill="#fcdad8"
            stroke="#b35a88"
            strokeWidth="3"
          />
        ))}
        <g transform="translate(17 21) rotate(32)">
          <path d="M-36 0a36 36 0 0 0 72 0Z" fill="#fff5b8" stroke="#faaf1e" strokeWidth="4" />
          <path d="M-29 4H29M0 0v31M0 0l-21 21M0 0l21 21" stroke="#ffcd44" strokeWidth="4" />
        </g>
      </g>
      <g transform="translate(203 240)">
        <circle r="80" fill="#a96f36" opacity=".28" />
        <circle cy="-6" r="76" fill="#fff5db" />
        <circle cy="-6" r="75" fill={fill('grain')} />
        <use href={'#' + id + 'sprig'} transform="rotate(45) scale(1.6)" />
        <use href={'#' + id + 'sprig'} transform="rotate(150) scale(1.3)" />
      </g>
      {(
        [
          [139, 147, 72, '#c64b1c'],
          [111, 259, 49, '#f3ac1b'],
          [198, 321, 39, '#447a42'],
        ] as const
      ).map(([x, y, r, color], i) => (
        <g key={x} transform={'translate(' + x + ' ' + y + ') scale(' + r / 70 + ')'}>
          <circle cx="4" cy="7" r="71" fill="#3e2d20" opacity=".2" />
          <circle r="70" fill="#fff4d3" />
          <circle r="63" fill={color} stroke="#643616" strokeWidth="2" />
          {Array.from({ length: 21 }, (_, n) => (
            <circle
              key={n}
              cx={Math.cos(n * 2.4) * Math.sqrt(n) * 12}
              cy={Math.sin(n * 2.4) * Math.sqrt(n) * 12}
              r={i === 2 ? 4 : 6}
              fill={i === 1 ? '#d37516' : '#822910'}
              opacity=".42"
            />
          ))}
          {i === 0 &&
            [
              [20, 13],
              [-39, -8],
              [9, -37],
              [-20, 27],
            ].map(([a, b], j) => (
              <rect
                key={j}
                x={a}
                y={b}
                width="24"
                height="22"
                rx="4"
                fill="#ffc66a"
                stroke="#e98030"
                strokeWidth="3"
                transform={'rotate(' + (j * 23 - 19) + ',' + a + ',' + b + ')'}
              />
            ))}
          <path
            d="M-44-23C-8-65 62-30 39 13S-49 42-25 4Q-9-16 9-3"
            fill="none"
            stroke="#fff0bc"
            strokeWidth="4.2"
            strokeLinecap="round"
            opacity=".9"
          />
          <use href={'#' + id + 'sprig'} transform="translate(-3 -8) rotate(24) scale(1.3)" />
        </g>
      ))}
      <g fill="#ffbb39">
        <path d="M365 42q2 23 24 26-22 1-24 25-3-24-25-25 22-3 25-26M55 289q2 18 20 20-18 2-20 20-1-18-20-20 19-2 20-20M55 52q2 15 17 17-15 2-17 17-2-15-17-17 15-2 17-17" />
      </g>
    </svg>
  )
}
