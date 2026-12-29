// Original vector characters. Strokes scale with the reserved illustration area.
function Shine({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <path
      transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
      fill="#ffda48"
      strokeWidth="2.7"
      d="M0 -13 C1 -5 4 -2 10 0 Q2 2 0 13 Q-2 2 -10 0 Q-1 -2 0 -13Z"
    />
  );
}
function Heart({
  x,
  y,
  s = 1,
  r = -12,
}: {
  x: number;
  y: number;
  s?: number;
  r?: number;
}) {
  return (
    <path
      transform={
        "translate(" + x + " " + y + ") rotate(" + r + ") scale(" + s + ")"
      }
      fill="#ff8778"
      strokeWidth="2.8"
      d="M0 11C-5 7-15 1-13-6Q-10-15 0-7C8-15 16-9 13-2Q11 4 0 11Z"
    />
  );
}
function Hug() {
  return (
    <>
      <Shine x={40} y={84} s={0.92} />
      <Shine x={262} y={108} s={0.75} />
      <Heart x={95} y={32} s={0.83} r={-18} />
      <Heart x={244} y={47} s={0.67} r={21} />
      <path strokeWidth="3" d="m61 48 8 8m-17 3 10 4m175 19 12-6m-8 14 12-2" />
      <path
        fill="#fff"
        d="M153 59C139 37 135 14 146 10Q160 4 177 49C179 31 187 5 201 10Q217 16 202 53C234 62 244 101 224 119Q239 131 232 146Q226 161 202 158Q183 163 162 157Q145 161 137 155Q127 147 139 133L139 120C111 111 115 71 153 59Z"
      />
      <path
        strokeWidth="0"
        fill="#ffd0bf"
        d="M157 51Q141 19 150 20Q155 18 168 48ZM187 46Q196 14 202 21Q206 25 195 48Z"
      />
      <path fill="#fff" d="M228 132C251 124 251 155 231 150" />
      <path fill="#fff" d="M193 153Q191 142 202 141" />
      <path
        stroke="none"
        fill="#f3eee7"
        d="M158 124Q200 131 220 118Q210 132 172 137Z"
      />
      <ellipse
        fill="#ffb5a5"
        stroke="none"
        cx="208"
        cy="102"
        rx="11"
        ry="6"
        transform="rotate(-9 208 102)"
      />
      <path d="M184 90q5 7 11 -1m-35 8q3 4 7 0q3 4 6-1" />
      <path
        fill="#ffac39"
        d="M83 149Q66 164 94 161L109 155M122 153Q115 164 139 160Q155 159 145 151"
      />
      <path
        fill="#ffd442"
        d="M65 114Q59 85 81 67C78 65 67 59 73 53Q77 49 90 57C85 47 89 42 95 44Q101 45 104 57C129 52 155 68 156 98C160 110 173 124 162 142Q150 159 114 156Q73 156 64 143C48 144 41 131 45 126Q47 122 58 126Q54 115 65 114Z"
      />
      <path
        stroke="none"
        fill="#ffbc38"
        d="M63 131Q85 155 144 148Q137 155 109 154Q76 153 63 141Z"
      />
      <path stroke="#fff4ac" strokeWidth="6" d="M78 88q4-12 16-16" />
      <path d="M108 92q5 8 12 1m21-2q4 5 8-1" />
      <ellipse cx="100" cy="105" rx="11" ry="6" fill="#ff9e79" stroke="none" />
      <path
        fill="#ff9648"
        strokeWidth="2.9"
        d="M128 102Q134 94 142 100Q146 103 140 106Q133 109 128 102Z"
      />
      <path
        fill="#fff"
        d="M206 116C197 123 179 126 161 118Q147 113 145 122C141 135 176 146 193 138"
      />
      <path
        fill="#ffd442"
        d="M95 123Q101 143 134 136C150 133 160 118 149 113Q143 110 137 116Q125 124 114 119"
      />
      <path
        strokeWidth="2.3"
        stroke="#f17e64"
        d="m96 103 -2 4m9-4 -2 4m103-6 -1 3m8-4 -1 3"
      />
    </>
  );
}
function Friend({ kind }: { kind: number }) {
  const explorer = kind === 0;
  return (
    <>
      <Shine x={57} y={92} />
      <Shine x={248} y={65} s={0.86} />
      <Shine x={224} y={128} s={0.58} />
      <path
        fill="#ffac39"
        d="M122 143Q97 162 129 158L139 149M163 148Q189 166 191 153L174 144"
      />
      <path
        fill="#ffd143"
        d="M93 100Q88 53 135 42Q120 27 129 23Q136 20 145 37Q146 20 156 24Q163 27 154 41C193 42 206 72 205 100Q217 153 152 152Q89 155 93 100Z"
      />
      <path stroke="#fff5b2" strokeWidth="7" d="M107 76q4-10 15-16" />
      <path
        fill="#ffab83"
        stroke="none"
        d="M103 96a10 6 0 1 0 20 0a10 6 0 1 0-20 0M178 96a10 6 0 1 0 20 0a10 6 0 1 0-20 0"
      />
      {kind === 2 ? (
        <path d="M117 84q7 8 12 0m39 0q7 8 12 0" />
      ) : (
        <g fill="#242321">
          <ellipse cx="126" cy="83" rx="2" ry="3" />
          <ellipse cx="173" cy="83" rx="2" ry="3" />
        </g>
      )}
      <path fill="#ff983d" d="M140 91Q149 81 159 91Q151 103 140 91Z" />
      {explorer && (
        <>
          <path
            fill="#9fcab0"
            d="M80 72C81 62 95 57 98 56Q102 18 145 18Q187 15 199 53Q222 56 221 68Q178 50 80 72Z"
          />
          <path fill="#fbf0cd" d="M102 45Q141 35 194 41L199 53Q141 47 98 56Z" />
          <path d="M105 110Q65 111 75 127Q81 138 96 131" fill="#ffd143" />
          <path strokeWidth="11" d="M196 105l-15 35" />
          <circle cx="208" cy="85" r="28" fill="#c2ebf9" fillOpacity=".64" />
          <path d="m210 66q14 2 16 16" stroke="#fff" strokeWidth="6" />
          <path d="M172 116q3-13 18-7q17 6-2 23q-8 7-13 1" fill="#ffd143" />
        </>
      )}
      {kind === 1 && (
        <>
          <path
            d="M107 110Q65 81 71 111Q77 136 97 135M193 110Q232 84 230 108Q228 133 202 135"
            fill="#ffd143"
          />
          <g transform="translate(70 42) rotate(-22)">
            <path
              fill="#ffdf54"
              d="M-9 13C-9 6-21 6-21-10A21 21 0 1 1 21-10C21 3 11 5 10 13Z"
            />
            <path fill="#fff" d="M-10 13H10V23Q0 33-10 23Z" />
            <path d="M0 11L-4-4L0 0L6-4L1 11M-31-12h-7m63 16 8 5" />
          </g>
        </>
      )}
      {kind === 2 && (
        <>
          <path
            d="M149 122C134 111 108 109 94 111L100 151Q130 150 149 160Q173 150 200 151L207 111Q173 108 149 122Z"
            fill="#a6d9f8"
          />
          <path
            d="M150 154V122M101 111V104Q131 102 149 118Q168 104 200 104V110"
            fill="#fff"
          />
          <path
            d="M104 124Q85 109 83 126Q84 142 106 141Q117 137 104 124ZM194 124Q213 109 215 126Q214 142 192 141Q181 137 194 124Z"
            fill="#ffd143"
          />
          <Heart x={214} y={35} s={0.77} r={14} />
        </>
      )}
      {kind === 3 && (
        <>
          <path d="M151 129V96" />
          <path
            fill="#85c68d"
            d="M151 119q2-32 34-30q0 24-34 30M149 119q-30-2-34-22q24-4 34 22"
          />
          <path d="M120 124H180L173 157H127Z" fill="#ff9e7e" />
          <path
            fill="#ffd143"
            d="M102 114Q132 114 132 130Q130 144 106 136M198 114Q168 114 168 130Q170 144 194 136"
          />
        </>
      )}
    </>
  );
}
export function Art({ word }: { word: string }) {
  const kind =
    word === "explore"
      ? 0
      : word === "inspire"
        ? 1
        : ["flourish", "potential", "expand"].includes(word)
          ? 3
          : [...word].reduce((a, c) => a + c.charCodeAt(0), 0) % 4;
  return (
    <svg
      className="art"
      viewBox="0 0 300 178"
      fill="none"
      stroke="#2a241e"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse cx="151" cy="158" rx="111" ry="9" fill="#f2ede0" stroke="none" />
      {word === "embrace" ? <Hug /> : <Friend kind={kind} />}
    </svg>
  );
}
