// PPISBOOK reaction icons: original round SVG artwork (no emoji), used in the picker, counts and Like button.
const RX = (() => {
  const TYPES = ["like", "love", "care", "haha", "wow", "sad", "angry"];
  const LABEL = { like: "Like", love: "Love", care: "Care", haha: "Haha", wow: "Wow", sad: "Sad", angry: "Angry" };
  const FILL = { like: "like", love: "love", care: "yellow", haha: "yellow", wow: "yellow", sad: "yellow", angry: "angry" };
  const INK = "#5a3a00";

  const FACE = {
    like: '<rect x="8.4" y="15" width="3.6" height="8.6" rx="1.1" fill="#fff"/><path d="M13.6 15l2.6-5.4c.4-.8 1.6-1 2.2-.3.5.6.5 1.3.3 1.9L17.6 14h4.7c1.3 0 2.2 1.2 1.9 2.4l-1.2 5.5c-.2 1-1.1 1.6-2.1 1.6h-7.3z" fill="#fff"/>',
    love: '<path d="M16 23.4C9.4 18.8 8 16 8 13.5c0-2.3 1.8-4 4-4 1.6 0 3.2.9 4 2.4.8-1.5 2.4-2.4 4-2.4 2.2 0 4 1.7 4 4 0 2.5-1.4 5.300-8 9.900z" fill="#fff"/>',
    haha: `<path d="M9.4 13.4q2.100-2.800 4.200 0M18.400 13.400q2.100-2.800 4.200 0" fill="none" stroke="${INK}" stroke-width="1.700" stroke-linecap="round"/><path d="M9.200 17h13.600c0 4.400-2.900 7.200-6.800 7.200S9.200 21.400 9.200 17z" fill="${INK}"/><path d="M12.400 22.300c1.300-1.500 6-1.500 7.200 0-1.800 1.500-5.400 1.500-7.200 0z" fill="#ff7b8c"/>`,
    wow: `<ellipse cx="11.300" cy="13.300" rx="1.700" ry="2.100" fill="${INK}"/><ellipse cx="20.700" cy="13.300" rx="1.700" ry="2.100" fill="${INK}"/><path d="M8.800 9.200q2.500-1.800 5 0M18.200 9.200q2.500-1.800 5 0" fill="none" stroke="${INK}" stroke-width="1.400" stroke-linecap="round"/><ellipse cx="16" cy="21.800" rx="2.600" ry="3.500" fill="${INK}"/>`,
    sad: `<circle cx="11.500" cy="14.600" r="1.600" fill="${INK}"/><circle cx="20.500" cy="14.600" r="1.600" fill="${INK}"/><path d="M8.800 11.800l4.200-1.200M23.200 11.800l-4.200-1.200" fill="none" stroke="${INK}" stroke-width="1.400" stroke-linecap="round"/><path d="M11.200 23q4.800-4.200 9.600 0" fill="none" stroke="${INK}" stroke-width="1.800" stroke-linecap="round"/><path d="M23.400 17.600c1.200 1.600 1.700 2.600.1 3.500-1.600-.9-1.300-1.900-.1-3.500z" fill="#5ec9ff"/>`,
    angry: '<path d="M8.600 11l5.200 2.300M23.400 11l-5.200 2.300" fill="none" stroke="#4a1208" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="15.800" r="1.500" fill="#4a1208"/><circle cx="20" cy="15.800" r="1.500" fill="#4a1208"/><path d="M11.400 23.400q4.600-4.200 9.200 0" fill="none" stroke="#4a1208" stroke-width="1.900" stroke-linecap="round"/>',
  };

  FACE.care = `<path d="M9.200 11.600q2-2.600 4.200 0M18.600 11.600q2-2.600 4.200 0" fill="none" stroke="${INK}" stroke-width="1.600" stroke-linecap="round"/><circle cx="9.300" cy="14.300" r="1.800" fill="#ff8fa0" opacity=".6"/><circle cx="22.700" cy="14.300" r="1.800" fill="#ff8fa0" opacity=".6"/><path d="M12.800 14.600q3.200 2.400 6.400 0" fill="none" stroke="${INK}" stroke-width="1.500" stroke-linecap="round"/><circle cx="9.800" cy="21.600" r="2.500" fill="#ffc83d"/><circle cx="22.200" cy="21.600" r="2.500" fill="#ffc83d"/><path d="M16 28.200C11 24.700 9.900 22.600 9.900 21c0-1.800 1.400-3.100 3.100-3.100 1.200 0 2.300.6 3 1.700.7-1.100 1.800-1.700 3-1.700 1.700 0 3.100 1.300 3.100 3.100 0 1.600-1.100 3.700-6.100 7.200z" fill="#f3274f" stroke="#fff" stroke-width="1.100" stroke-linejoin="round"/>`;
  const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="rxg-like" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#84b8ff"/><stop offset="1" stop-color="#4a6df0"/></linearGradient>
    <linearGradient id="rxg-love" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8aa6"/><stop offset="1" stop-color="#ea2f58"/></linearGradient>
    <linearGradient id="rxg-yellow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffec96"/><stop offset="1" stop-color="#ffb52e"/></linearGradient>
    <linearGradient id="rxg-angry" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffa779"/><stop offset="1" stop-color="#e5412d"/></linearGradient>
  </defs></svg>`;
  const mount = () => { if (!document.getElementById("rx-sprite")) { const d = document.createElement("div"); d.id = "rx-sprite"; d.innerHTML = SPRITE; document.body.prepend(d); } };
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);

  function icon(type, size = 20) {
    const t = FACE[type] ? type : "like";
    return `<svg class="rx-ic" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="url(#rxg-${FILL[t]})"/><ellipse cx="16" cy="7.500" rx="9" ry="4.500" fill="#fff" opacity=".18"/>${FACE[t]}</svg>`;
  }
  return { TYPES, LABEL, icon };
})();