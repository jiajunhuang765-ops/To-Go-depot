// Every word the site shows, in both languages. Shared by the server and the browser.
// The Chinese site has the same pages under /zh: "/product/12/ckc16" and "/zh/product/12/ckc16".

export const LANGS = { en: { tag: 'en', locale: 'en-US' }, zh: { tag: 'zh-Hans', locale: 'zh-CN' } };
export const at = (lang, path) => (lang === 'zh' ? '/zh' : '') + path;
export const splitLang = path => /^\/zh(?=\/|$)/.test(path) ? ['zh', path.slice(3) || '/'] : ['en', path];
export const say = (lang, key, ...args) => { const s = TEXT[lang][key]; return typeof s === 'function' ? s(...args) : s; };

// What a product or category is called in each language. If one language was left blank, the other is used.
export const descOf = (p, lang) => lang === 'zh' ? p.descZh || p.desc : p.desc || p.descZh;
export const nameOf = (c, lang) => lang === 'zh' ? c.nameZh || c.name : c.name || c.nameZh;
// Some codes carry a Chinese name, like 02055绿像香米. The English site shows just 02055.
export const codeOf = (p, lang) => lang === 'zh' ? p.code : p.code.replace(/\s*[(（]?\p{Script=Han}+[)）]?/gu, '').trim() || p.code;

export const UNITS = ['case', 'box', 'bag', 'pack', 'each'];

// The flag shows the language you switch to.
const star = (x, y, r, turn = 0) => `<path fill="#ffde00" d="M${Array.from({ length: 10 }, (_, i) => { const a = (i * 36 + turn - 90) * Math.PI / 180, d = i % 2 ? r * .382 : r; return `${(x + d * Math.cos(a)).toFixed(2)} ${(y + d * Math.sin(a)).toFixed(2)}`; }).join('L')}z"/>`;
export const FLAGS = {
  zh: `<svg viewBox="0 0 30 20" aria-hidden="true"><path fill="#de2910" d="M0 0h30v20H0z"/>${star(5, 5, 3)}${star(10, 2, 1, 23)}${star(12, 4, 1, 46)}${star(12, 7, 1, 70)}${star(10, 9, 1, 21)}</svg>`,
  en: `<svg viewBox="0 0 30 20" aria-hidden="true"><path fill="#fff" d="M0 0h30v20H0z"/><path stroke="#b22234" stroke-width="1.540" d="M0 .77h30M0 3.850h30M0 6.920h30M0 10h30M0 13.080h30M0 16.150h30M0 19.230h30"/><path fill="#3c3b6e" d="M0 0h13v10.770H0z"/><path stroke="#fff" stroke-width="1.100" stroke-linecap="round" stroke-dasharray="0 2.200" d="M1.100 1.500h11M2.200 3.450h9M1.100 5.400h11M2.200 7.350h9M1.100 9.300h11"/></svg>`,
};

const n1 = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const TEXT = {
  en: {
    switchLabel: '中文', switchTo: '切换到中文版',
    // customer pages
    searchHint: 'Search code or description', searchLabel: 'Search products by code or description', clearSearch: 'Clear search',
    myList: 'My list', myListEmpty: 'My list, empty', myListWith: n => `My list, ${n1(n, 'product')}`,
    heroHead: 'Cups, lids, straws and takeout supplies', heroText: 'Search by product code, or describe what you need.',
    heroArt: 'A row of takeout cups: iced tea with tapioca pearls, a hot drink cup, a noodle bowl and a stack of lids',
    shopByCategory: 'Shop by category', allProducts: 'All products', showMore: 'Show more products',
    count: n => n1(n, 'product'), countOf: (n, total) => `${n} of ${n1(total, 'product')}`,
    results: q => `Results for “${q}”`, quoted: q => `“${q}”`, noMatch: q => `No match for “${q}”`,
    noMatchText: 'Check the spelling, or try fewer words. Search looks at product codes and descriptions.',
    goneHead: 'That product isn’t here', goneText: 'It may have been removed. Try searching for it.', seeAll: 'See all products',
    emptyCategory: 'Nothing in this category yet', emptyCategoryText: 'Check back soon, or look through everything we carry.',
    noProducts: 'No products yet', checkBack: 'Check back soon.', pageNotFound: 'Page not found',
    aboutStore: store => `Browse cups, lids, straws and takeout supplies at ${store}. Search by product code or description.`,
    aboutCategory: (name, store) => `${name} from ${store}. Search by product code or description.`,
    copyCode: 'Copy code', copied: code => `Copied ${code}`, copyBlocked: 'Copying is blocked by this browser',
    noPhoto: 'No photo yet', imageUnavailable: 'Image unavailable',
    unit: { case: 'case', box: 'box', bag: 'bag', pack: 'pack', each: 'each' },
    soldBy: unit => ({ case: 'Sold by the case', box: 'Sold by the box', bag: 'Sold by the bag', pack: 'Sold by the pack', each: 'Sold individually' })[unit] || '',
    stock: 'Stock', inStock: 'In stock', outOfStock: 'Out of stock',
    quantityOf: code => `Quantity of ${code}`,
    oneLess: code => `One less: ${code}`, oneMore: code => `One more: ${code}`,
    // the order list
    keepShopping: 'Keep shopping', clearList: 'Clear list', clearListSure: 'Clear everything?', printList: 'Print list',
    listEmpty: 'Your list is empty', listEmptyText: 'Use the arrows on any product to set how many you need, then come back here to print it.', browse: 'Browse products',
    orderList: 'Order list', orderFile: no => `Order list ${no}`, date: 'Date', listNo: 'List no.', poNo: 'P.O. no.',
    who: 'Name or company', phone: 'Phone', email: 'Email', poNumber: 'P.O. number', address: 'Address', notes: 'Notes', customer: 'Customer',
    qty: 'Qty', unitHead: 'Unit', itemCode: 'Item code', description: 'Description', remove: 'Remove', removeLabel: code => `Remove ${code}`, removed: code => `Removed ${code}`,
    total: n => `Total quantity, ${n1(n, 'product')}`,
    dropped: n => `${n1(n, 'product')} no longer sold ${n === 1 ? 'was' : 'were'} taken off your list`,
    // customer registration
    register: 'Register', regTitle: 'Customer Registration Form', regLead: 'Please fill out the form below to register.',
    firstName: 'First Name', lastName: 'Last Name', jobTitle: 'Your Title', mainPhone: 'Primary Contact Number', emailOptional: 'Email Address (optional)', restaurantName: 'Restaurant Name', companyName: 'Company Name, as shown on your sales tax permit',
    streetAddress: 'Street Address', city: 'City', state: 'State', zip: 'ZIP Code', taxNumber: 'Texas Sales Tax Number (11 digits)', ownerIdPicture: 'Picture of Owner’s ID', ownerIdHint: 'Driver’s license or other photo ID', permitPicture: 'Picture of Sales Tax Permit', permitHint: 'The whole page, easy to read',
    itemsBought: 'What will you buy from us to resell?', businessType: 'What does your business do or sell?',
    certHead: 'Resale certificate', certLead: 'This fills in from your answers above. Read it before you sign.', signHere: 'Sign here with your finger or mouse', signAgain: 'Clear and sign again',
    signNote: 'By signing, you agree to the statements on the certificate above. Giving a false resale certificate is a crime.', regSend: 'Sign and register', regPrivacy: 'Only the store can open your ID, permit and certificate.',
    regDone: 'You’re registered', regDoneText: 'Thank you. The store has your information and your signed certificate.', getCopy: 'Download your copy',
    needThis: 'Fill this in.', englishOnly: 'Use English letters here. This goes on the Texas form.', badPhone: 'Enter the full phone number with area code.', badEmail: 'Check this email address.', badZip: 'Enter a 5-digit ZIP code.', badPermit: 'Enter all 11 digits from your sales tax permit.', needThisPicture: 'Add this picture.', needSignature: 'Sign in the box.', registrationsFull: 'The store can’t take more registrations right now. Please contact the store.',
    registrations: 'Registrations', newRegistrations: n => `${n1(n, 'new customer registration')}`, noRegistrations: 'No registrations yet. When a customer registers from the bottom of the site, it shows up here.', seeCertificate: 'Signed certificate (PDF)', seeOwnerId: 'Owner’s ID', seePermit: 'Sales tax permit', taxNo: n => `Sales tax no. ${n}`, registrationDeleted: 'Registration deleted', addressMissing: 'Your store’s address is blank on the certificates customers sign. Add it under Store details.',
    // asking for a product
    askHead: 'Can’t find it? Request a product', askText: 'Tell us what you’re looking for and add a picture. Only the store sees your request.',
    askName: 'Product name (required)', askDesc: 'Description (required)', askDescHint: 'Size, color, material, how many you need', askPicture: 'Picture (required)', askPictureHint: 'A photo or screenshot of the product', askContact: 'Your name and phone or email (optional)', askContactHint: 'So the store can get back to you',
    sendRequest: 'Send request', sending: 'Sending…', requestSent: 'Request sent', requestSentText: 'Thank you. The store will look into it.', askAnother: 'Request another product',
    needRequestName: 'Enter the product’s name.', needRequestDesc: 'Describe the product.', needPicture: 'Add a picture of the product.', tooManyRequests: 'Too many requests were sent. Try again in an hour.', requestsFull: 'The store can’t take more requests right now. Try again another day.', notSent: 'That didn’t send. Check your connection and try again.',
    productRequests: 'Product requests', requestsWaiting: n => `${n1(n, 'product request')} from customers`, viewRequests: 'View', noRequests: 'No requests yet. When a customer sends one from the bottom of the site, it shows up here.', openPicture: name => `Open the picture of ${name}`, requestDeleted: 'Request deleted',
    // owner pages
    storeLogin: 'Store login', logOut: 'Log out', password: 'Password', logIn: 'Log in', wrongPassword: 'That password isn’t right.', tooMany: 'Too many attempts. Wait a minute, then try again.',
    storeDetails: 'Store details', editStoreDetails: 'Edit store details', editCategories: 'Edit categories', editProduct: 'Edit product',
    addShort: 'Add', addRest: ' product', addProduct: 'Add product', editing: code => `Edit ${code}`, saveProduct: 'Save product', saveChanges: 'Save changes', saveAnother: 'Save and add another', saving: 'Saving…', cancel: 'Cancel', close: 'Close',
    catalogEmpty: 'Your catalog is empty', addFirst: 'Add a product code and a description, and a photo if you have one. It shows up on the site right away.', addAProduct: 'Add a product',
    productImage: 'Product image', chooseImage: 'Choose an image', dropImage: 'or drop or paste one here', chooseImageLabel: 'Choose a product image', selectedImage: 'Selected product image',
    productCode: 'Product code', descEn: 'English description', descZh: 'Chinese description', descHint: '16 oz clear PET cold cup, 98 mm rim, 1,000 per case', descZhHint: '16oz 透明PET冷饮杯，98毫米口径，每箱1000个',
    blankNote: 'If you leave one language blank, the site shows the other.', soldByLabel: 'Sold by', notSet: 'Not set', categories: 'Categories',
    added: code => `Added ${code}`, saved: code => `Saved ${code}`, deleted: code => `Deleted ${code}`, del: 'Delete', delSure: 'Delete for good?', editThat: 'Edit that product',
    catsLead: 'Type to rename. Click an icon to change it. Deleting a category keeps its products in the catalog.', addCategory: 'Add a category', saveCategories: 'Save categories', categoriesSaved: 'Categories saved',
    newCategory: 'new category', changeIcon: 'Change icon', moveUp: 'Move up', moveDown: 'Move down', nameEn: 'English name', nameZh: 'Chinese name',
    detailsLead: 'These appear at the top of every list a customer prints. The name is also used across the site.', storeName: 'Store name', saveDetails: 'Save details', detailsSaved: 'Store details saved',
    // problems
    needCode: 'Enter a product code.', longCode: 'Use 60 characters or fewer for the code.', needDesc: 'Enter a description.', longDesc: 'Use 4,000 characters or fewer for the description.',
    taken: code => `${code} is already in the catalog.`, badImage: 'Choose the image again.', notImage: 'That file isn’t an image. Choose a JPG, PNG, WebP or GIF.', unreadable: 'This browser can’t read that image. Save it as a JPG or PNG and try again.',
    needName: 'Enter your store’s name.', needCategory: 'Give this category a name.', longCategory: 'Use 40 characters or fewer for the name.', twinCategory: name => `You already have a category called ${name}.`,
    notAllowed: 'Not allowed.', expired: 'Your login has expired.', loginAgain: 'Log in again', thenSave: ', then come back and save.', badRequest: 'Bad request.', alreadyDeleted: 'That product was already deleted.', wasDeleted: 'That product was deleted.', notFound: 'Not found.', tooLarge: 'That file is too large.',
    broken: 'Something went wrong on the server. Try again.', offline: 'That didn’t save. Check your connection and try again.', notSaved: 'That didn’t save. Try again.',
  },
  zh: {
    switchLabel: 'English', switchTo: 'Switch to English',
    searchHint: '搜索产品编号或名称', searchLabel: '按产品编号或名称搜索', clearSearch: '清除搜索',
    myList: '我的清单', myListEmpty: '我的清单，暂无产品', myListWith: n => `我的清单，${n}种产品`,
    heroHead: '杯子、杯盖、吸管与外卖用品', heroText: '输入产品编号，或描述您需要的产品。',
    heroArt: '一排外卖杯：珍珠冰奶茶、热饮杯、面碗和一叠杯盖',
    shopByCategory: '按类别选购', allProducts: '全部产品', showMore: '显示更多产品',
    count: n => `共${n}种产品`, countOf: (n, total) => `${total}种产品中找到${n}种`,
    results: q => `“${q}”的搜索结果`, quoted: q => `“${q}”`, noMatch: q => `没有找到“${q}”`,
    noMatchText: '请检查输入是否正确，或减少关键词。可搜索产品编号和名称。',
    goneHead: '找不到这个产品', goneText: '它可能已下架，请试试搜索。', seeAll: '查看全部产品',
    emptyCategory: '这个类别暂时没有产品', emptyCategoryText: '请稍后再来，或浏览全部产品。',
    noProducts: '暂时没有产品', checkBack: '请稍后再来。', pageNotFound: '找不到页面',
    aboutStore: store => `${store} 供应杯子、杯盖、吸管与外卖用品。可按产品编号或名称搜索。`,
    aboutCategory: (name, store) => `${store} 供应${name}。可按产品编号或名称搜索。`,
    copyCode: '复制编号', copied: code => `已复制 ${code}`, copyBlocked: '此浏览器不允许复制',
    noPhoto: '暂无图片', imageUnavailable: '图片无法显示',
    unit: { case: '箱', box: '盒', bag: '袋', pack: '包', each: '个' },
    soldBy: unit => ({ case: '按箱出售', box: '按盒出售', bag: '按袋出售', pack: '按包出售', each: '按个出售' })[unit] || '',
    stock: '库存', inStock: '有货', outOfStock: '缺货',
    quantityOf: code => `${code} 的数量`,
    oneLess: code => `减少一件：${code}`, oneMore: code => `增加一件：${code}`,
    keepShopping: '继续选购', clearList: '清空清单', clearListSure: '确定全部清空？', printList: '打印清单',
    listEmpty: '您的清单是空的', listEmptyText: '用产品上的箭头选好数量，再回到这里打印。', browse: '浏览产品',
    orderList: '订货单', orderFile: no => `订货单 ${no}`, date: '日期', listNo: '单号', poNo: '采购单号',
    who: '姓名或公司', phone: '电话', email: '电子邮箱', poNumber: '采购单号', address: '地址', notes: '备注', customer: '客户',
    qty: '数量', unitHead: '单位', itemCode: '产品编号', description: '产品名称', remove: '移除', removeLabel: code => `移除 ${code}`, removed: code => `已移除 ${code}`,
    total: n => `总数量，共${n}种产品`,
    dropped: n => `有${n}种产品已停售，已从您的清单中移除`,
    register: '客户注册', regTitle: '客户注册表', regLead: '请填写以下表格完成注册。',
    firstName: '名字', lastName: '姓氏', jobTitle: '您的职位', mainPhone: '主要联系电话', emailOptional: '电子邮箱（选填）', restaurantName: '餐馆名称', companyName: '公司名称（与销售税许可证一致）',
    streetAddress: '街道地址', city: '城市', state: '州', zip: '邮编', taxNumber: '德州销售税号（11位数字）', ownerIdPicture: '店主证件照片', ownerIdHint: '驾照或其他带照片的证件', permitPicture: '销售税许可证照片', permitHint: '请拍下整页，字迹清晰',
    itemsBought: '您将向我们购买哪些用于转售的商品？（请用英文）', businessType: '您的公司经营或销售什么？（请用英文）',
    certHead: '转售证明', certLead: '以下表格会根据您填写的内容自动填好。签名前请先阅读。', signHere: '请用手指或鼠标在此签名', signAgain: '清除并重新签名',
    signNote: '签名即表示您同意上方证明中的声明。提供虚假的转售证明属于犯罪行为。', regSend: '签名并注册', regPrivacy: '只有店家能打开您的证件、许可证和证明。',
    regDone: '注册成功', regDoneText: '谢谢！店家已收到您的资料和已签名的证明。', getCopy: '下载您的副本',
    needThis: '请填写此项。', englishOnly: '请用英文填写，此内容会印在德州表格上。', badPhone: '请输入包括区号的完整电话号码。', badEmail: '请检查邮箱地址。', badZip: '请输入5位数邮编。', badPermit: '请输入销售税许可证上的11位数字。', needThisPicture: '请添加这张照片。', needSignature: '请在框内签名。', registrationsFull: '店家暂时无法接收更多注册，请直接联系店家。',
    registrations: '客户注册', newRegistrations: n => `${n}位新客户注册`, noRegistrations: '暂时没有注册。客户在网站底部注册后，会显示在这里。', seeCertificate: '已签名的证明（PDF）', seeOwnerId: '店主证件', seePermit: '销售税许可证', taxNo: n => `销售税号 ${n}`, registrationDeleted: '注册资料已删除', addressMissing: '客户签名的证明上没有您店铺的地址，请在“店铺资料”中填写。',
    askHead: '没找到？告诉我们您需要的产品', askText: '请描述您要找的产品并附上图片。只有店家能看到您的请求。',
    askName: '产品名称（必填）', askDesc: '产品描述（必填）', askDescHint: '尺寸、颜色、材质、需要的数量', askPicture: '产品图片（必填）', askPictureHint: '产品照片或截图', askContact: '您的姓名和电话或邮箱（选填）', askContactHint: '方便店家回复您',
    sendRequest: '发送请求', sending: '正在发送…', requestSent: '请求已发送', requestSentText: '谢谢！店家会查看您的请求。', askAnother: '再请求一个产品',
    needRequestName: '请输入产品名称。', needRequestDesc: '请描述该产品。', needPicture: '请添加产品图片。', tooManyRequests: '发送的请求过多，请一小时后再试。', requestsFull: '店家暂时无法接收更多请求，请改天再试。', notSent: '没有发送成功，请检查网络后重试。',
    productRequests: '产品请求', requestsWaiting: n => `客户发来${n}个产品请求`, viewRequests: '查看', noRequests: '暂时没有请求。客户在网站底部发送后，会显示在这里。', openPicture: name => `打开“${name}”的图片`, requestDeleted: '请求已删除',
    storeLogin: '商家登录', logOut: '退出登录', password: '密码', logIn: '登录', wrongPassword: '密码不正确。', tooMany: '尝试次数过多，请等一分钟再试。',
    storeDetails: '店铺资料', editStoreDetails: '编辑店铺资料', editCategories: '编辑类别', editProduct: '编辑产品',
    addShort: '添加', addRest: '产品', addProduct: '添加产品', editing: code => `编辑 ${code}`, saveProduct: '保存产品', saveChanges: '保存修改', saveAnother: '保存并继续添加', saving: '正在保存…', cancel: '取消', close: '关闭',
    catalogEmpty: '您还没有产品', addFirst: '填写产品编号和名称，有图片也可以一起上传。保存后会立即显示在网站上。', addAProduct: '添加一个产品',
    productImage: '产品图片', chooseImage: '选择图片', dropImage: '也可以拖放或粘贴到这里', chooseImageLabel: '选择产品图片', selectedImage: '已选的产品图片',
    productCode: '产品编号', descEn: '英文名称和说明', descZh: '中文名称和说明', descHint: '16 oz clear PET cold cup, 98 mm rim, 1,000 per case', descZhHint: '16oz 透明PET冷饮杯，98毫米口径，每箱1000个',
    blankNote: '如果只填一种语言，另一种语言的网站也会显示它。', soldByLabel: '销售单位', notSet: '未设置', categories: '类别',
    added: code => `已添加 ${code}`, saved: code => `已保存 ${code}`, deleted: code => `已删除 ${code}`, del: '删除', delSure: '确定永久删除？', editThat: '编辑该产品',
    catsLead: '直接输入即可改名，点图标可更换图标。删除类别不会删除其中的产品。', addCategory: '添加类别', saveCategories: '保存类别', categoriesSaved: '类别已保存',
    newCategory: '新类别', changeIcon: '更换图标', moveUp: '上移', moveDown: '下移', nameEn: '英文名称', nameZh: '中文名称',
    detailsLead: '这些资料会印在客户清单的顶部，店名也会显示在整个网站上。', storeName: '店名', saveDetails: '保存资料', detailsSaved: '店铺资料已保存',
    needCode: '请输入产品编号。', longCode: '产品编号不能超过60个字符。', needDesc: '请输入产品名称。', longDesc: '产品说明不能超过4000个字符。',
    taken: code => `${code} 已经在产品目录中。`, badImage: '请重新选择图片。', notImage: '这个文件不是图片，请选择 JPG、PNG、WebP 或 GIF。', unreadable: '此浏览器无法读取这张图片，请另存为 JPG 或 PNG 后再试。',
    needName: '请输入店名。', needCategory: '请输入类别名称。', longCategory: '类别名称不能超过40个字符。', twinCategory: name => `已经有名为“${name}”的类别。`,
    notAllowed: '不允许此操作。', expired: '您的登录已过期。', loginAgain: '重新登录', thenSave: '，然后回到这里保存。', badRequest: '请求无效。', alreadyDeleted: '该产品已被删除。', wasDeleted: '该产品已被删除。', notFound: '找不到。', tooLarge: '文件太大。',
    broken: '服务器出现问题，请重试。', offline: '没有保存成功，请检查网络后重试。', notSaved: '没有保存成功，请重试。',
    icons: { food: '饮料和汉堡', restaurant: '餐盘和餐具', appliance: '搅拌机', bag: '纸袋', boba: '珍珠奶茶杯', pearls: '拱盖珍珠杯', jelly: '果冻罐', syrup: '糖浆壶', tea: '茶叶袋', bowl: '热碗', plate: '盘子', cup: '带盖热饮杯', foldbox: '折叠餐盒', straw: '吸管和叶子', utensils: '刀叉', truck: '送货车', gloves: '手套', soup: '汤杯', salad: '叠放餐盒', microwave: '微波炉', lid: '杯盖', roll: '纸卷', spray: '喷雾瓶', icecream: '冰淇淋', box: '纸箱', tag: '标签', eco: '环保餐盒', clamshell: '连盖餐盒', clear: '透明盒', sushi: '寿司', foil: '锡纸盘', groceries: '米袋和酱油瓶', milktea: '奶茶杯和吸管', foamcup: '泡沫杯和杯盖', soupsauce: '汤杯和酱料杯', takeout: '黑色餐盒', ecobox: '带叶子的环保盒', foambox: '泡沫连盖盒', clearbox: '透明连盖盒', pail: '外卖纸盒和面条', sushibox: '寿司盒', foilpan: '铝箔盘和锡纸卷', bags: '纸袋和塑料袋', cutlery: '筷子、叉和勺', napkins: '餐巾和纸巾卷', cleaning: '手套和清洁剂' },
  },
};
