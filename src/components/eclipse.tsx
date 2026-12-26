// A repeatable sky keeps the same star positions across server renders.
function stars(seed: number, count: number) {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  return Array.from({ length: count }, () => {
    const x = (random() * 110).toFixed(2);
    const y = (random() * 110).toFixed(2);
    return `${x}vw ${y}vh 0 rgba(231,239,255,${(0.18 + random() * 0.7).toFixed(2)})`;
  }).join(',');
}

export function Eclipse() {
  return (
    <div className="eclipse" aria-hidden="true">
      <i className="stardust" style={{ boxShadow: stars(77, 340) }} />
      <i className="stardust bright" style={{ boxShadow: stars(31, 48) }} />
      <i className="meteor" />
      <i className="meteor second" />
      <div className="blue-moon" />
      <div className="copper-world" />
    </div>
  );
}
