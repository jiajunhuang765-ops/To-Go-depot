// Icons for categories: line drawings on a 48 × 48 grid, then colour pictures. Shared by the server and the browser.
const dot = (x, y, r = 1.8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const ring = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const line = d => `<path d="${d}"/>`;
const glove = line('M8 43V34l-4-9c-.8-2 2-3.200 3-1.400L9 27V12a1.900 1.900 0 0 1 3.800 0V9a1.900 1.900 0 0 1 3.800 0v3a1.900 1.900 0 0 1 3.800 0v21l-1.400 3v7zM12.800 12v10M16.600 12v10M8 39h11');

// Colour pictures for categories, drawn on a 96 × 96 grid: flat shapes on a soft round background.
const f = (color, d, more = '') => `<path fill="${color}" d="${d}"${more}/>`;
const r = (color, x, y, w, h, rx = 2) => `<rect fill="${color}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const o = (color, x, y, rx, ry = rx) => `<ellipse fill="${color}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const s = (color, width, d) => `<path fill="none" stroke="${color}" stroke-width="${width}" d="${d}"/>`;
const shade = d => f('#24150f', d, ' opacity=".13"');
const glass = d => f('#fff', d, ' opacity=".55"');
const art = (background, ...shapes) => `<g stroke="none" transform="scale(.5)"><circle cx="48" cy="48" r="47" fill="${background}"/>${shapes.join('')}</g>`;
const maki = x => o('#24150f', x, 50.500, 8.500) + o('#fff', x, 50.500, 6.300) + o('#f26a1b', x, 50.500, 2.800);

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
  groceries: ['Rice sack and soy sauce', art('#ffe08a', f('#fff', 'M19 26l7 5h22l7-5-3 11c4 12 4 27 2 38H20c-2-11-2-26 2-38z'), shade('M46 31h2l7-5-3 11c4 12 4 27 2 38h-9c2-14 2-30 1-44z'), f('#e8336d', 'M19.300 47h35.400c.5 5 .5 10 .2 15H19.100c-.3-5-.3-10 .2-15z'), s('#fff', 2.500, 'M37 59v-9M37 57c-5 0-7-2-7-6 4 0 7 2 7 6zM37 57c5 0 7-2 7-6-4 0-7 2-7 6z'), r('#f26a1b', 62, 20, 11, 7), f('#4a2415', 'M63.500 27h8v8c0 6 6 7 6 14v23a3 3 0 0 1-3 3h-14a3 3 0 0 1-3-3V49c0-7 6-8 6-14z'), r('#ffe3c2', 57.500, 51, 20, 14, 0), r('#e8336d', 57.500, 56, 20, 4, 0))],
  milktea: ['Milk tea cup and straws', art('#ffc9d6', s('#e8336d', 5, 'M40 38l6-24'), glass('M21 37a20 20 0 0 1 40 0z'), f('#d98f52', 'M22 41h38l-4 38H26z'), f('#ffe3c2', 'M22 41h38l-1.100 10H23.100z'), shade('M50 41h10l-4 38h-9z'), r('#fff', 18, 36, 46, 6, 3), o('#24150f', 32, 74, 3.500), o('#24150f', 41, 75, 3.500), o('#24150f', 50, 73.500, 3.500), o('#24150f', 36, 67, 3.500), o('#24150f', 46, 67, 3.500), s('#f26a1b', 5, 'M71 25v54'), s('#3f9b57', 5, 'M79 30v44'))],
  foamcup: ['Foam cups and lid', art('#a9d6ec', f('#fff', 'M25 17h20l3 6H22z'), r('#fff', 17, 23, 36, 5), shade('M45 17l3 6h5v5H42l1-11z'), f('#fff', 'M20 40h30l-4 39H24z'), shade('M42 40h8l-4 39h-7z'), r('#fff', 17, 35, 36, 6, 3), f('#fff', 'M54 56h24l-3.500 23h-17z'), shade('M71 56h7l-3.500 23H69z'), r('#fff', 51, 51, 30, 6, 3), shade('M54 57h24l-.3 2H54.300z'), shade('M20 41h30l-.2 2H20.200z'))],
  soupsauce: ['Soup container and sauce cup', art('#ffd2a6', f('#fff', 'M19 34h38l-4 45H23z'), f('#f2913d', 'M20.300 47h35.400L53 79H23z'), o('#3f9b57', 30, 55, 3), o('#ffe08a', 41, 60, 4), o('#3f9b57', 34, 68, 3), o('#e8336d', 46, 51, 2.500), shade('M48 34h9l-4 45h-8z'), f('#24150f', 'M22 24h32l3 6H19z'), r('#24150f', 16, 29, 44, 6), f('#b3261e', 'M53 62h28l-4 17H57z'), shade('M73 62h8l-4 17h-6z'), r('#fff', 50, 57, 34, 6, 3))],
  takeout: ['Black containers with lids', art('#f9c3a4', glass('M31 26l4-9h26l4 9z'), r('#24150f', 23, 25, 50, 5), f('#3f2c23', 'M27 30h42l-4 13H31z'), glass('M23 53l5-10h40l5 10z'), r('#24150f', 14, 52, 68, 6), f('#3f2c23', 'M19 58h58l-6 21H25z'), s('#f26a1b', 3, 'M36 66h24'), shade('M66 58h11l-6 21h-9z'))],
  ecobox: ['Hinged box with a leaf', art('#cdeac0', f('#f3e0bd', 'M19 54l8-20h42l8 20z'), r('#c99c62', 13, 52, 70, 6), f('#dfbd88', 'M19 58h58l-6 20H25z'), shade('M66 58h11l-6 20h-9z'), f('#3f9b57', 'M43 44c-5-19 10-31 34-30 2 22-11 36-34 30z'), s('#cdeac0', 2.500, 'M38 51c5-12 14-21 27-27'))],
  foambox: ['Foam hinged container', art('#cfc6f2', f('#fff', 'M21 45l6-27h42l6 27z'), f('#e3deee', 'M29 40l4-17h30l4 17z'), f('#f7f5fb', 'M18 50h60l-6 29H24z'), s('#cbc4dc', 3, 'M48 52v25M49 64h25'), shade('M67 50h11l-6 29h-9z'), r('#fff', 13, 44, 70, 7, 3), shade('M18 51h60l-.5 2.500H18.500z'))],
  clearbox: ['Clear hinged box', art('#9fdcd6', o('#3f9b57', 33, 47, 9), o('#6cbf5b', 46, 43, 10), o('#3f9b57', 61, 47, 9), o('#e23b2e', 39, 47, 5.500), o('#e23b2e', 56, 44, 5), glass('M19 50l8-27h42l8 27z'), f('#6cbf5b', 'M22 57h52l-4 15H26z'), glass('M19 56h58l-6 22H25z'), r('#fff', 13, 49, 70, 7, 3), s('#fff', 3, 'M29 43l5-14M36 36l2.500-7'))],
  pail: ['Takeout pail with noodles', art('#ffd257', s('#a35a26', 4, 'M34 38L26 12M42 38L38 11'), o('#ffe9b8', 40, 38, 9, 8), o('#ffe9b8', 54, 38, 10, 9), s('#e0a94a', 2, 'M34 38a6 5 0 0 1 12 0M47 38a7 6 0 0 1 14 0M51 38a3 3 0 0 1 6 0'), f('#e6dcd6', 'M22 40l12-7 7 8zM74 40l-12-7-7 8z'), f('#fff', 'M22 40h52l-8 39H30z'), shade('M64 40h10l-8 39h-8z'), f('#d6262b', 'M48 47l13 8H35zM39 57h18v3H39zM48 60l10 6H38zM41 68h14v5H41z'))],
  sushibox: ['Sushi box', art('#ffb9c9', maki(31), maki(48.500), r('#fff', 58, 50, 17, 9, 4), f('#f57a3d', 'M57 52c0-7 4-9 10-9s10 3 10 9z'), s('#ffd9c2', 1.800, 'M63 44l-2 7M69 43.500l-2 7'), f('#fff', 'M17 60l7-33h48l7 33z', ' opacity=".38"'), s('#fff', 3, 'M28 42l2.500-10M35 36l1-4'), r('#d6262b', 11, 58, 74, 5), f('#24150f', 'M15 63h66l-6 14H21z'))],
  foilpan: ['Foil pan and foil roll', art('#a9cdf0', f('#c9d5dd', 'M65 25h12v34l-3-3-3 3-3-3-3 3z'), r('#f4f8fa', 24, 17, 53, 17, 8.500), shade('M27 28h49c-1.500 4-4 6-7.500 6h-36c-2.500 0-4.500-2-5.500-6z'), o('#dbe4ea', 31, 25.500, 7, 8.500), o('#b57a43', 31, 25.500, 3.500, 4.300), f('#b4c2cb', 'M16 56h50l-6 23H22z'), s('#8c9ea9', 2.500, 'M27 61l2 13M36 61l1 13M46 61l-1 13M55 61l-2 13'), r('#f4f8fa', 11, 51, 60, 6, 3))],
  bags: ['Paper and plastic bags', art('#c4e6b8', s('#8a5526', 3, 'M26 36v-7a8 8 0 0 1 16 0v7'), f('#d9a064', 'M17 35h33v43H17z'), f('#b57a43', 'M50 35l5 5v38h-5z'), s('#8a5526', 2.500, 'M26 52h15M26 58h10'), f('#e8336d', 'M56 22h8v13c0 6 7 6 7 0V22h8v56H56z'), s('#fff', 3, 'M61 54h13M61 61h13'), shade('M73 22h6v56h-6z'))],
  cutlery: ['Chopsticks, fork and spoon', art('#ffc48c', s('#a35a26', 4.500, 'M22 24l6 52M34 18l-3 60'), s('#e8336d', 4.700, 'M22.800 31l1 8M33.300 32l-.4 8'), s('#fff', 4, 'M43 18v15a8 8 0 0 0 16 0V18M51 18v61'), o('#24150f', 71, 32, 8, 12), s('#24150f', 4.500, 'M71 42v32'), o('#5a4035', 69, 30, 3, 7))],
  napkins: ['Napkins and paper towel', art('#cfc6f2', f('#fff', 'M16 26h36v46c0 9-36 9-36 0z'), shade('M42 26h10v46c0 3-4 5-10 6z'), o('#f4f1fb', 34, 26, 18, 8), o('#b57a43', 34, 26, 6, 2.700), s('#dcd6ea', 2, 'M16 50c0 8 36 8 36 0'), f('#ffd2a6', 'M42 57l8-9h33l-7 9z'), f('#f26a1b', 'M42 57h34v21H42z'), f('#b84a0c', 'M76 57l7-9v19l-7 11z'), s('#ffd2a6', 2, 'M42 62h34M42 67.300h34M42 72.600h34'))],
  cleaning: ['Glove and cleaning bottle', art('#a5e0d3', '<g transform="translate(9 10) scale(1.600)">' + f('#2f7fd1', 'M8 43V34l-4-9c-.8-2 2-3.200 3-1.400L9 27V12a1.900 1.900 0 0 1 3.800 0V9a1.900 1.900 0 0 1 3.800 0v3a1.900 1.900 0 0 1 3.800 0v21l-1.400 3v7z') + s('#1f5f9f', 1, 'M12.800 13v9M16.600 13v9') + r('#1f5f9f', 7.500, 39, 12, 4, 1) + '</g>', r('#fff', 57, 33, 11, 8, 0), f('#24150f', 'M54 20h19l7 6v5H66v4H55v-6h-3v7h-3V26z'), f('#e8336d', 'M56 41h13l9 14v20a4 4 0 0 1-4 4H52a4 4 0 0 1-4-4V55z'), r('#fff', 48, 58, 30, 12, 0), s('#e8336d', 2.500, 'M54 64h18'), shade('M66 41h3l9 14v20a4 4 0 0 1-4 4h-4V55z'))],
  tag: ['Tag', line('M6 6h17l20 20-17 17L6 23z') + ring(15, 15, 3)],
};
export const icon = name => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(ICONS[name] || ICONS.tag)[1]}</svg>`;

// What a brand-new store starts with. Every one can be renamed, moved or deleted on the site.
export const STARTERS = [['Food & beverages', 'food', '食品饮料'], ['Restaurant supplies', 'restaurant', '餐厅用品'], ['Appliances & tools', 'appliance', '电器工具'], ['General supplies', 'bag', '日常用品'], ['Boba', 'boba', '珍珠'], ['Popping pearls', 'pearls', '爆爆珠'], ['Jellies', 'jelly', '果冻'], ['Syrups', 'syrup', '糖浆'], ['Tea leaves', 'tea', '茶叶'], ['Bowls', 'bowl', '碗'], ['Plates', 'plate', '盘子'], ['Cups & lids', 'cup', '杯子和杯盖'], ['Fold-to-go', 'foldbox', '折叠餐盒'], ['Straws', 'straw', '吸管'], ['Utensils', 'utensils', '餐具'], ['Warehouse supplies', 'truck', '仓库用品'], ['Gloves', 'gloves', '手套'], ['Deli & soup containers', 'soup', '汤杯和熟食盒'], ['Salad containers', 'salad', '沙拉盒'], ['Microwaveable containers', 'microwave', '微波餐盒']];
