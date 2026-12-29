// Line icons for categories, drawn on a 48 × 48 grid. Shared by the server and the browser.
const dot = (x, y, r = 1.8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const ring = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const line = d => `<path d="${d}"/>`;
const glove = line('M8 43V34l-4-9c-.8-2 2-3.200 3-1.400L9 27V12a1.900 1.900 0 0 1 3.800 0V9a1.900 1.900 0 0 1 3.800 0v3a1.900 1.900 0 0 1 3.800 0v21l-1.400 3v7zM12.800 12v10M16.600 12v10M8 39h11');

export const ICONS = {
  food: ['Drink and burger', line('M4 16h18M6 16l2 27h10M12 16V6l5-1.500M22 29c0-6 4-9.500 11-9.500S44 23 44 29zM21 33c2 3 4 3 5.800 0 2 3 4 3 5.800 0 2 3 4 3 5.800 0 2 3 4 3 5.800 0M22 38h22v2a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3z') + dot(30, 25, 1) + dot(35, 24, 1) + dot(38, 26, 1)],
  restaurant: ['Plate with cutlery', ring(24, 24, 20) + line('M19 12c-3.500 2-4.500 7-4.500 13H19M19 12v24M27 12v6.500a3.500 3.500 0 0 0 7 0V12M30.500 12v24')],
  appliance: ['Blender', line('M13 7h20l-2.500 22h-15zM12 7h22M20 7V4h6v3M32.500 11H39v11h-7.500M15.500 29h15L33 44H13zM25 13h4M25 18h3.500M25 23h3') + ring(23, 37, 2.5)],
  bag: ['Paper bag', line('M12 13h24v31H12zM12 13l3-7h18l3 7M19 6v11l3-2.500 3 2.500V6M31 20v24')],
  boba: ['Boba cup', line('M12 14l3 30h18l3-30M8 14h32M25 14l4-10 4 1.500-3.400 8.500') + dot(19, 40, 2.2) + dot(24.500, 40.500, 2.2) + dot(29.800, 39.500, 2.2) + dot(21.500, 35.500, 2.2) + dot(27.500, 35, 2.2)],
  pearls: ['Dome cup with pearls', line('M13 18a11 11 0 0 1 22 0M9 18h30M12.500 18l3 26h17l3-26M26 7.500l3-5h5') + ring(19, 24, 1.7) + ring(26, 26, 1.7) + ring(30.500, 22.500, 1.7) + ring(21, 32, 1.7) + ring(28.500, 33, 1.7) + ring(22, 39, 1.7) + ring(28, 39.500, 1.7)],
  jelly: ['Jar with jelly cubes', line('M16 12h20v4H16zM15 16h22v25a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3zM15 22H8v13h7M26 12l4-9 4 1.500M18.500 35.500l5.500-2 2 5.500-5.500 2zM28 33l5.500 1.500-1.500 5.500-5.500-1.500zM21 26.500l5-1.500 1.500 5-5 1.500z')],
  syrup: ['Syrup jug', line('M11 20l6-9h7V5h9v6h1a3 3 0 0 1 3 3v27a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3zM24 11h9M17 18l2.500-3H31v3zM11 25h26M11 37h26')],
  tea: ['Tea pouch', line('M11 5h26v38H11zM11 10h26M11 38h26M19 31c0-9 4-14 12-14 0 9-4 14-12 14zM17 34l8.500-10.500')],
  bowl: ['Hot bowl', line('M5 24h38c0 9-6 16-14 17H19C11 40 5 33 5 24zM18 41v3h12v-3M16 19c-3-3.500 3-6 0-10M24 19c-3-3.500 3-6 0-10M32 24l6-14a2.600 2.600 0 0 1 4.800 2L37 24')],
  plate: ['Plate', ring(24, 24, 19) + ring(24, 24, 12)],
  cup: ['Hot cup with lid', line('M13 13l3 31h16l3-31M10 13h28v-3H10zM13 10l2-6h18l2 6M14 23h20M15 35h18')],
  foldbox: ['Fold-to-go box', line('M9 23l15 6 15-6v14l-15 7-15-7zM24 29v15M9 23l-5-5 14-5 6 4 6-4 14 5-5 5M9 23l15-6 15 6M17 13.500L12.500 3M22 15.500L17.500 4')],
  straw: ['Straw and leaf', line('M11 43l11-27 11-8 3 4-9.500 7L15.500 45zM22 16l4.500 3M29 38c0-7 5-11 14-11 0 8-5 12-14 11zM26 42l9-8.500')],
  utensils: ['Knife and fork', line('M19 4c-5 4-7 12-7 22h7M19 4v40M28 4v11a4.500 4.500 0 0 0 9 0V4M32.500 4v40')],
  truck: ['Delivery truck', line('M10 37H4V11h24v26H18M28 19h8l8 9v9h-4M31 37h-3M32 23h3l4.500 5H32zM11 18h10v9H11zM16 18v4') + ring(14, 37, 4) + ring(35.500, 37, 4)],
  gloves: ['Gloves', glove + `<g transform="matrix(-1 0 0 1 48 0)">${glove}</g>`],
  soup: ['Soup container', line('M7 20h22l-2.500 24h-17zM5 16h26v4H5zM13 12c-2.500-3 2.500-4 0-8M21 12c-2.500-3 2.500-4 0-8M39 24v20') + '<ellipse cx="39" cy="17" rx="4.500" ry="7"/>'],
  salad: ['Stacked containers', line('M15 4h18v3H15zM16.500 7h15l-1.500 7H18zM12 17h24v3H12zM13.500 20h21l-2 8h-17zM8 31h32v3H8zM10 34h28l-2 10H12z')],
  microwave: ['Microwave', line('M3 10h42v28H3zM8 15h23v18H8zM36 15h4.500v6H36zM9 38v3M39 38v3M13 20c2-2 3.500 2 5.500 0s3.500 2 5.500 0 2 1 2.500.500M13 24.500c2-2 3.500 2 5.500 0s3.500 2 5.500 0 2 1 2.500.500M13 29h13') + ring(38.250, 31, 2.2)],
  lid: ['Lid', line('M8 30a16 15 0 0 1 32 0M4 30h40v6H4zM21 15.500h6')],
  roll: ['Paper roll', '<ellipse cx="24" cy="11" rx="15" ry="6.500"/><ellipse cx="24" cy="11" rx="4.500" ry="2"/>' + line('M9 11v26c0 3.500 6.700 6.500 15 6.500S39 40.500 39 37V11M9 25c0 3.500 6.700 6.500 15 6.500S39 28.500 39 25')],
  spray: ['Spray bottle', line('M19 19h10l4 8v17H15V27zM20 19v-5h8v5M17 14V5h14l5 4v3h-8v2zM17 9h-4v5M15 31h18')],
  icecream: ['Ice cream', line('M13 24l11 21 11-21M11 24h26M13 24a11 11 0 0 1 22 0M18.500 34.500l9-10.500M22.500 42l9.500-12')],
  box: ['Shipping box', line('M6 14l18-9 18 9v20l-18 9-18-9zM6 14l18 9 18-9M24 23v20M15 9.500l18 9v7')],
  eco: ['Eco-friendly container', line('M5 27h38l-4 16H9zM8 33h32M24 27c0-11 5-18 16-19 0 11-5 18-16 19zM24 27l9.500-12M24 27c-1-8-5-12-13-13 0 8 5 12 13 13z')],
  clamshell: ['Hinged container', line('M11 6h26l4 15H7zM14.500 10h19l2 7.500h-23zM5 21h38v4H5zM7 25l4 17h26l4-17M25 25v17M25 33.500h14')],
  clear: ['Clear container', line('M7 11h34v5H7zM12 11l2-5h20l2 5M10 16l3 27h22l3-27M16.500 22l1.300 13M22 22l.5 6M12.500 38h23')],
  sushi: ['Sushi', line('M4 34h40l-4 8H8zM5 10.500l38-6.500M6 15l37-3') + ring(14, 26, 8) + ring(14, 26, 3) + ring(34, 26, 8) + ring(34, 26, 3) + dot(14, 26, 1) + dot(34, 26, 1)],
  foil: ['Foil pan', line('M3 15h42v4H3zM6 19l5 21h26l5-21M15 25l1.500 9M24 25v9M33 25l-1.500 9M10 15l3-6h22l3 6')],
  tag: ['Tag', line('M6 6h17l20 20-17 17L6 23z') + ring(15, 15, 3)],
};
export const icon = name => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(ICONS[name] || ICONS.tag)[1]}</svg>`;

// What a brand-new store starts with. Every one can be renamed, moved or deleted on the site.
export const STARTERS = [['Food & beverages', 'food', '食品饮料'], ['Restaurant supplies', 'restaurant', '餐厅用品'], ['Appliances & tools', 'appliance', '电器工具'], ['General supplies', 'bag', '日常用品'], ['Boba', 'boba', '珍珠'], ['Popping pearls', 'pearls', '爆爆珠'], ['Jellies', 'jelly', '果冻'], ['Syrups', 'syrup', '糖浆'], ['Tea leaves', 'tea', '茶叶'], ['Bowls', 'bowl', '碗'], ['Plates', 'plate', '盘子'], ['Cups & lids', 'cup', '杯子和杯盖'], ['Fold-to-go', 'foldbox', '折叠餐盒'], ['Straws', 'straw', '吸管'], ['Utensils', 'utensils', '餐具'], ['Warehouse supplies', 'truck', '仓库用品'], ['Gloves', 'gloves', '手套'], ['Deli & soup containers', 'soup', '汤杯和熟食盒'], ['Salad containers', 'salad', '沙拉盒'], ['Microwaveable containers', 'microwave', '微波餐盒']];
