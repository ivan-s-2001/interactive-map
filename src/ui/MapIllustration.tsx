/** An illustration of the shared map, never used as game state. */
export function MapIllustration() {
  return (
    <svg
      className="map-illustration"
      viewBox="0 0 640 640"
      fill="none"
      aria-hidden="true"
    >
      <rect width="640" height="640" rx="40" fill="#e9eee7" />
      <g stroke="#d5ded2" strokeWidth="1.5">
        <path d="M-30 170C90 50 150 250 280 140S510 50 680 180M-30 190C90 70 150 270 280 160S510 70 680 200M-30 210C90 90 150 290 280 180S510 90 680 220M-30 230C90 110 150 310 280 200S510 110 680 240M-30 450C100 330 210 530 350 420S540 330 680 430M-30 470C100 350 210 550 350 440S540 350 680 450M-30 490C100 370 210 570 350 460S540 370 680 470M-30 510C100 390 210 590 350 480S540 390 680 490" />
      </g>
      <path
        d="M470-30C270 90 460 180 350 300S260 490 170 670"
        stroke="#c6dce6"
        strokeWidth="66"
      />
      <path
        d="M-20 320C180 230 180 370 350 300S520 300 670 220"
        stroke="#d8d0bd"
        strokeWidth="18"
      />
      <path
        d="M-20 320C180 230 180 370 350 300S520 300 670 220"
        stroke="#faf8f0"
        strokeWidth="12"
      />
      <g fill="#d2dcca" stroke="#bdccb5" strokeWidth="2">
        <circle cx="110" cy="150" r="24" />
        <circle cx="145" cy="122" r="30" />
        <circle cx="160" cy="165" r="22" />
        <circle cx="460" cy="450" r="30" />
        <circle cx="500" cy="430" r="25" />
        <circle cx="510" cy="478" r="32" />
      </g>
      <g fill="#f7f4ed" stroke="#c7bca9" strokeWidth="3" strokeLinejoin="round">
        <path d="m155 355 65-10 10 54-65 10zM220 235l58 6-5 41-58-6zM425 218l50-8 9 44-50 8z" />
      </g>
      <path
        d="M242 360C280 350 290 310 340 297"
        stroke="#007aff"
        strokeWidth="3"
        strokeDasharray="5 9"
        strokeLinecap="round"
      />
      <g stroke="white" strokeWidth="5">
        <circle cx="238" cy="361" r="24" fill="#007aff" />
        <circle cx="342" cy="297" r="24" fill="#e18b4e" />
        <circle cx="444" cy="315" r="24" fill="#8d79c5" />
      </g>
      <g
        fill="white"
        fontSize="18"
        fontWeight="600"
        textAnchor="middle"
        fontFamily="system-ui, sans-serif"
      >
        <text x="238" y="367">
          А
        </text>
        <text x="342" y="303">
          М
        </text>
        <text x="444" y="321">
          Л
        </text>
      </g>
      <rect x="285" y="354" width="145" height="40" rx="14" fill="white" />
      <circle cx="304" cy="374" r="4" fill="#007aff" />
      <text
        x="318"
        y="379"
        fill="#34363b"
        fontSize="14"
        fontFamily="system-ui, sans-serif"
      >
        Встречаемся здесь
      </text>
    </svg>
  );
}
