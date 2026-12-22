export function AmbientWaves() {
  return (
    <div className="ambient-waves" aria-hidden="true">
      {['#ed8961', '#60bbeb'].map((color, layer) => (
        <svg key={color} viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none">
          <defs>
            <linearGradient id={'strand-' + layer}>
              <stop stopColor={color} stopOpacity=".65" />
              <stop offset=".48" stopColor={color} stopOpacity=".12" />
              <stop offset="1" stopColor={color} stopOpacity=".9" />
            </linearGradient>
          </defs>
          {Array.from({ length: 25 }, (_, i) => (
            <path
              key={i}
              d={`M-10 ${210 + i * 12} C410 ${-250 + i * 20} 780 ${950 - i * 22} 1450 ${520 + i * 9}`}
              stroke={`url(#strand-${layer})`}
              strokeOpacity={0.09 + 0.22 * Math.sin(Math.PI * i / 24)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      ))}
    </div>
  );
}
