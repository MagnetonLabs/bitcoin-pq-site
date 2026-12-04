"use client";
import { useEffect, useRef } from "react";
export default function Tree() {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    function draw() {
      const w = c.clientWidth,
        h = c.clientHeight,
        d = Math.min(devicePixelRatio, 2);
      c.width = w * d;
      c.height = h * d;
      const g = c.getContext("2d");
      g.scale((d * w) / 520, (d * h) / 270);
      g.lineWidth = 0.8;
      for (let x = 12; x < 520; x += 16)
        for (let y = 12; y < 270; y += 16) {
          g.fillStyle = "#35404c";
          g.fillRect(x, y, 1, 1);
        }
      const node = (level, n) => [
        260 + ((n + 0.5 - 2 ** level / 2) * 430) / 2 ** level,
        44 + level * 52,
      ];
      for (let level = 0; level < 4; level++)
        for (let n = 0; n < 2 ** level; n++) {
          const [x, y] = node(level, n);
          const lit = n === [0, 1, 2, 5][level];
          if (level < 3)
            for (let j = 0; j < 2; j++) {
              const [a, b] = node(level + 1, n * 2 + j);
              g.strokeStyle =
                lit && n * 2 + j === [1, 2, 5][level] ? "#ffa349" : "#67717f";
              g.beginPath();
              g.moveTo(x, y + 7);
              g.lineTo(x, y + 23);
              g.lineTo(a, y + 23);
              g.lineTo(a, b - 5);
              g.stroke();
            }
          g.fillStyle = lit ? "#ffa349" : "#182531";
          g.strokeStyle = lit ? "#ffc184" : "#8494a4";
          g.fillRect(x - 6, y - 6, 12, 12);
          g.strokeRect(x - 6, y - 6, 12, 12);
        }
      g.font = "12px monospace";
      g.fillStyle = "#b9c1c8";
      g.textAlign = "center";
      g.fillText("Merkle root", 260, 22);
      g.fillStyle = "#ffb16b";
      g.fillText("Committed script path", 330, 233);
    }
    const observer = new ResizeObserver(draw);
    observer.observe(c);
    draw();
    return () => observer.disconnect();
  }, []);
  return (
    <figure className="merkle-tree">
      <canvas
        ref={ref}
        role="img"
        aria-label="Merkle tree with one committed script path highlighted"
      />
      <figcaption>
        P2MR <span>Pay-to-Merkle-Root</span>
      </figcaption>
    </figure>
  );
}
