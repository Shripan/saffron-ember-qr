/**
 * TableQR — Bespoke Warm Editorial SVG Dish Artwork
 * Crisp, zero-dependency vector illustrations for every menu dish.
 */
(function (global) {
  'use strict';

  const ART = {
    bruschetta: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f7ece0"/><stop offset="100%" stop-color="#e8d2b8"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-b)"/>
      <circle cx="60" cy="62" r="44" fill="#fffaf4" stroke="#e0cdb6" stroke-width="2"/>
      <ellipse cx="60" cy="64" rx="34" ry="22" fill="#c98a4b"/>
      <ellipse cx="60" cy="61" rx="30" ry="18" fill="#e5b173"/>
      <circle cx="48" cy="59" r="9" fill="#c84b31"/>
      <circle cx="71" cy="60" r="8" fill="#d95f3c"/>
      <circle cx="59" cy="57" r="10" fill="#fffdf7"/>
      <path d="M52 50c4-6 10-6 14 0" stroke="#2d6a4f" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="66" cy="52" r="5" fill="#2d6a4f"/>
      <path d="M40 67q20 6 40-3" stroke="#5b3326" stroke-width="1.8" fill="none" opacity="0.6" stroke-linecap="round"/>
    </svg>`,

    lotus: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-l" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fae9dd"/><stop offset="100%" stop-color="#ecc3aa"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-l)"/>
      <circle cx="60" cy="62" r="42" fill="#2a201b"/>
      <circle cx="60" cy="62" r="36" fill="#3a2c24"/>
      <g transform="translate(60,62)">
        <circle cx="-12" cy="-8" r="13" fill="#c84b31" stroke="#f0a875" stroke-width="2"/>
        <circle cx="-12" cy="-8" r="2.2" fill="#3a2c24"/>
        <circle cx="11" cy="-5" r="14" fill="#d96a38" stroke="#f5c08d" stroke-width="2"/>
        <circle cx="11" cy="-5" r="2.4" fill="#3a2c24"/>
        <circle cx="-2" cy="12" r="13" fill="#b84227" stroke="#f0a875" stroke-width="2"/>
        <circle cx="-2" cy="12" r="2.2" fill="#3a2c24"/>
        <circle cx="0" cy="0" r="2" fill="#fff3d6"/>
        <circle cx="15" cy="12" r="2" fill="#fff3d6"/>
        <path d="M-16 8l10-16" stroke="#4f8a5b" stroke-width="2.5" stroke-linecap="round"/>
      </g>
    </svg>`,

    prawns: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f6ebe2"/><stop offset="100%" stop-color="#e3c7b5"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-p)"/>
      <circle cx="60" cy="62" r="44" fill="#fdfaf5" stroke="#d8c3ae" stroke-width="2"/>
      <path d="M35 66c0-18 18-26 30-16 8 6 7 18-2 22 4-8 1-14-7-15-9-1-13 6-13 13z" fill="#d96b43"/>
      <path d="M52 78c4-18 22-24 33-13 7 8 4 19-6 22 5-7 3-14-5-16-8-2-14 4-15 11z" fill="#c84b31"/>
      <circle cx="44" cy="48" r="9" fill="#f4d06f"/>
      <circle cx="44" cy="48" r="6" fill="#fbe29b"/>
      <circle cx="72" cy="47" r="2.5" fill="#2d6a4f"/>
      <circle cx="79" cy="54" r="2" fill="#2d6a4f"/>
      <circle cx="56" cy="54" r="2" fill="#2d6a4f"/>
    </svg>`,

    pizza: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-pz" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f7eadb"/><stop offset="100%" stop-color="#e3c6a7"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-pz)"/>
      <circle cx="60" cy="60" r="44" fill="#d79c5b"/>
      <circle cx="60" cy="60" r="36" fill="#c84b31"/>
      <circle cx="47" cy="48" r="9" fill="#fffaf0"/>
      <circle cx="73" cy="50" r="8" fill="#fffaf0"/>
      <circle cx="58" cy="72" r="10" fill="#fffaf0"/>
      <circle cx="42" cy="69" r="6" fill="#fffaf0"/>
      <circle cx="76" cy="72" r="6.5" fill="#fffaf0"/>
      <ellipse cx="60" cy="58" rx="6" ry="3.5" transform="rotate(-25 60 58)" fill="#2d6a4f"/>
      <ellipse cx="48" cy="62" rx="5" ry="3" transform="rotate(30 48 62)" fill="#2d6a4f"/>
      <ellipse cx="72" cy="63" rx="5" ry="3" transform="rotate(-40 72 63)" fill="#2d6a4f"/>
      <line x1="60" y1="16" x2="60" y2="104" stroke="#8a2c17" stroke-width="0.9" opacity="0.25"/>
      <line x1="16" y1="60" x2="104" y2="60" stroke="#8a2c17" stroke-width="0.9" opacity="0.25"/>
    </svg>`,

    pepperoni: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-pp" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f5e4d6"/><stop offset="100%" stop-color="#dfb79d"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-pp)"/>
      <circle cx="60" cy="60" r="44" fill="#c98744"/>
      <circle cx="60" cy="60" r="36" fill="#f3d28f"/>
      <circle cx="60" cy="60" r="33" fill="#c84b31" opacity="0.22"/>
      <circle cx="46" cy="46" r="8" fill="#9f2a1c"/>
      <circle cx="72" cy="45" r="8" fill="#9f2a1c"/>
      <circle cx="60" cy="61" r="8" fill="#b43422"/>
      <circle cx="43" cy="70" r="7.5" fill="#9f2a1c"/>
      <circle cx="74" cy="71" r="8" fill="#b43422"/>
      <circle cx="46" cy="46" r="2.2" fill="#e68a6a" opacity="0.5"/>
      <circle cx="72" cy="45" r="2.2" fill="#e68a6a" opacity="0.5"/>
      <path d="M35 55q25 18 50-5" stroke="#e9a93b" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.8"/>
    </svg>`,

    pasta: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-pa" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#faf0dc"/><stop offset="100%" stop-color="#ecd49e"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-pa)"/>
      <circle cx="60" cy="61" r="44" fill="#ede2d3" stroke="#cbb8a1" stroke-width="2.5"/>
      <circle cx="60" cy="61" r="34" fill="#e9a93b"/>
      <g fill="none" stroke="#f7cf73" stroke-width="6.5" stroke-linecap="round">
        <path d="M38 56c8-12 24-12 34-2"/>
        <path d="M40 69c10-10 28-8 38 4"/>
        <path d="M48 47c12 4 20 16 14 28"/>
      </g>
      <ellipse cx="62" cy="59" rx="7" ry="4" fill="#2d6a4f" transform="rotate(-20 62 59)"/>
      <ellipse cx="52" cy="65" rx="6" ry="3.5" fill="#2d6a4f" transform="rotate(35 52 65)"/>
      <circle cx="58" cy="52" r="2" fill="#fffdf7"/>
      <circle cx="70" cy="66" r="2" fill="#fffdf7"/>
      <circle cx="46" cy="58" r="1.8" fill="#1f1814"/>
    </svg>`,

    salmon: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-sa" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#eff3ee"/><stop offset="100%" stop-color="#d4dfd2"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-sa)"/>
      <circle cx="60" cy="62" r="44" fill="#ffffff" stroke="#d5ddd2" stroke-width="2"/>
      <ellipse cx="56" cy="70" rx="28" ry="18" fill="#f3ecd8"/>
      <line x1="34" y1="48" x2="86" y2="40" stroke="#2d6a4f" stroke-width="5" stroke-linecap="round"/>
      <line x1="38" y1="55" x2="88" y2="48" stroke="#3b825f" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M36 58l42-10c6 8 6 20-2 27l-38 6c-6-6-7-16-2-23z" fill="#e07a5f"/>
      <path d="M40 62l34-8" stroke="#f6c7b4" stroke-width="2" opacity="0.7"/>
      <path d="M44 70l32-7" stroke="#f6c7b4" stroke-width="2" opacity="0.7"/>
      <circle cx="82" cy="72" r="9" fill="#f4d06f"/>
      <circle cx="82" cy="72" r="6" fill="#fbe7a3"/>
    </svg>`,

    risotto: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-ri" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f2ece4"/><stop offset="100%" stop-color="#d8cbb8"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-ri)"/>
      <circle cx="60" cy="61" r="44" fill="#322822"/>
      <circle cx="60" cy="61" r="35" fill="#e8dcc8"/>
      <ellipse cx="48" cy="54" rx="10" ry="6" fill="#7a5c46" transform="rotate(-15 48 54)"/>
      <ellipse cx="72" cy="58" rx="9" ry="5.5" fill="#6b4e39" transform="rotate(20 72 58)"/>
      <ellipse cx="58" cy="72" rx="10" ry="5.5" fill="#85654e"/>
      <circle cx="60" cy="50" r="2.2" fill="#2d6a4f"/>
      <circle cx="46" cy="68" r="2" fill="#2d6a4f"/>
      <circle cx="70" cy="70" r="2" fill="#2d6a4f"/>
    </svg>`,

    spritz: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-sp" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fdece2"/><stop offset="100%" stop-color="#f6c6a8"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-sp)"/>
      <circle cx="60" cy="60" r="40" fill="#fffaf4" opacity="0.5"/>
      <path d="M36 42h48c0 24-11 38-24 38S36 66 36 42z" fill="#e05638" opacity="0.9"/>
      <path d="M36 42h48c0 11-11 16-24 16S36 53 36 42z" fill="#f79256" opacity="0.8"/>
      <rect x="57" y="79" width="6" height="22" fill="#f2e6d8"/>
      <ellipse cx="60" cy="101" rx="18" ry="4.5" fill="#e5d5c3"/>
      <circle cx="75" cy="40" r="11" fill="#c84b31" stroke="#fff4e6" stroke-width="2"/>
      <circle cx="49" cy="52" r="3" fill="#fff" opacity="0.6"/>
      <circle cx="64" cy="62" r="2.2" fill="#fff" opacity="0.6"/>
      <path d="M44 45l-8-14" stroke="#2d6a4f" stroke-width="3" stroke-linecap="round"/>
    </svg>`,

    coldbrew: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-cb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f4ece2"/><stop offset="100%" stop-color="#decbb4"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-cb)"/>
      <rect x="38" y="24" width="44" height="72" rx="8" fill="#ffffff" opacity="0.7" stroke="#c8b39b" stroke-width="2"/>
      <rect x="41" y="54" width="38" height="39" rx="5" fill="#f5d477"/>
      <rect x="41" y="34" width="38" height="24" rx="4" fill="#3a2519"/>
      <rect x="47" y="42" width="12" height="12" rx="3" fill="#fff" opacity="0.45"/>
      <rect x="61" y="47" width="12" height="12" rx="3" fill="#fff" opacity="0.45"/>
      <circle cx="68" cy="30" r="8" fill="#f4b942"/>
    </svg>`,

    tiramisu: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-ti" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f6ede3"/><stop offset="100%" stop-color="#dfd0be"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-ti)"/>
      <ellipse cx="60" cy="78" rx="42" ry="18" fill="#fffdf9" stroke="#d9cab6" stroke-width="2"/>
      <rect x="32" y="58" width="56" height="12" rx="3" fill="#4f2f21"/>
      <rect x="32" y="48" width="56" height="11" rx="3" fill="#fbf3e6"/>
      <rect x="32" y="38" width="56" height="11" rx="3" fill="#633c29"/>
      <rect x="32" y="29" width="56" height="10" rx="3" fill="#fffaf0"/>
      <rect x="32" y="29" width="56" height="4" rx="2" fill="#4b2919"/>
      <circle cx="48" cy="35" r="1.4" fill="#4b2919"/>
      <circle cx="62" cy="34" r="1.2" fill="#4b2919"/>
      <circle cx="74" cy="35" r="1.5" fill="#4b2919"/>
    </svg>`,

    cake: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="bg-ck" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f2f0e4"/><stop offset="100%" stop-color="#d7dbc2"/></linearGradient></defs>
      <rect width="120" height="120" fill="url(#bg-ck)"/>
      <ellipse cx="60" cy="78" rx="42" ry="18" fill="#fffdf8" stroke="#d5ccb8" stroke-width="2"/>
      <path d="M34 62c0-18 12-28 26-28s26 10 26 28v10H34V62z" fill="#d3a359"/>
      <path d="M34 58c10-8 22-4 26-10 4 6 16 2 26 10" fill="none" stroke="#fff9ec" stroke-width="6" stroke-linecap="round"/>
      <circle cx="52" cy="48" r="3" fill="#6a8e4e"/>
      <circle cx="62" cy="45" r="3.5" fill="#7aa35b"/>
      <circle cx="70" cy="50" r="2.8" fill="#5e8044"/>
    </svg>`
  };

  function getKey(item) {
    const n = String(item.name || '').toLowerCase();
    if (n.includes('bruschetta') || n.includes('burrata')) return 'bruschetta';
    if (n.includes('lotus')) return 'lotus';
    if (n.includes('prawn')) return 'prawns';
    if (n.includes('margherita')) return 'pizza';
    if (n.includes('pepperoni')) return 'pepperoni';
    if (n.includes('rigatoni') || n.includes('pasta')) return 'pasta';
    if (n.includes('salmon')) return 'salmon';
    if (n.includes('risotto') || n.includes('mushroom')) return 'risotto';
    if (n.includes('spritz') || n.includes('orange')) return 'spritz';
    if (n.includes('brew') || n.includes('coffee') || n.includes('tonic')) return 'coldbrew';
    if (n.includes('tiramisu')) return 'tiramisu';
    if (n.includes('cake') || n.includes('pistachio')) return 'cake';
    return null;
  }

  function renderDishArt(item) {
    if (item.image && (item.image.startsWith('http') || item.image.startsWith('data:image/'))) {
      return `<img src="${Store.esc(item.image)}" alt="${Store.esc(item.name)}" loading="lazy" />`;
    }
    const key = getKey(item);
    if (key && ART[key]) return ART[key].replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ');
    return `<div class="dish-fallback">${Store.esc(item.emoji || '🍽️')}</div>`;
  }

  global.DishArt = { render: renderDishArt };
})(window);
