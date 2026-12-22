/**
 * 《蓝色星原：旅谣》装备刷取筛选与规划器 - 公测 1.0.0.30 数据层
 * 数据来源：星原档案室 (promilia.wiki, 客户端 1.0.0.30 / 资源 35418184) 与 azurpromiliawiki.net (Ver 1.0, 更新至 2026-12-19) 交叉核验
 * 严格剔除公测前内测旧数据，仅包含 2026-11-26 公测及 2026-12-17 源千代实装后的正式数据。
 */

window.AP_DATA = (function () {
  const META = {
    gameTitle: '蓝色星原：旅谣',
    siteTitle: '蓝色星原装备刷取规划器',
    siteSubtitle: 'Azur Promilia · Equipment Farming & Filter Archive',
    version: 'VOL. 1.0.0.30',
    launchDate: '2026-11-26',
    dataUpdated: '2026-12-20',
    latestBanner: '源千代（2026-12-17 实装）',
    sources: [
      { name: '星原档案室 promilia.wiki', note: '国服 PC 公测 1.0.0.30 · 资源号 35418184' },
      { name: 'Azur Promilia Wiki', note: 'Ver 1.0 · 更新至 2026-12-19 交叉核验' }
    ]
  };

  const SLOTS = {
    weapon: { id: 'weapon', name: '武器', short: '武', order: 0 },
    top: { id: 'top', name: '上装', short: '上', order: 1 },
    bottom: { id: 'bottom', name: '下装', short: '下', order: 2 },
    earring: { id: 'earring', name: '耳环', short: '耳', order: 3 },
    ring: { id: 'ring', name: '戒指', short: '戒', order: 4 }
  };

  const SLOT_ORDER = ['weapon', 'top', 'bottom', 'earring', 'ring'];

  const ELEMENTS = {
    '火': { id: '火', key: 'fire' },
    '水': { id: '水', key: 'water' },
    '风': { id: '风', key: 'wind' },
    '地': { id: '地', key: 'earth' },
    '冰': { id: '冰', key: 'ice' },
    '雷': { id: '雷', key: 'thunder' },
    '木': { id: '木', key: 'wood' },
    '光': { id: '光', key: 'light' },
    '暗': { id: '暗', key: 'dark' },
    '无': { id: '无', key: 'none' }
  };

  const ROLES = ['猛攻', '爆发', '破坏', '增幅', '赋予'];

  const STAR_UP_COSTS = [
    { star: 0, addCopies: 1, totalCopies: 1, addUni: 0, totalUni: 0, label: '★0（本体）' },
    { star: 1, addCopies: 1, totalCopies: 2, addUni: 14000, totalUni: 14000, label: '★1' },
    { star: 2, addCopies: 1, totalCopies: 3, addUni: 15000, totalUni: 29000, label: '★2' },
    { star: 3, addCopies: 2, totalCopies: 5, addUni: 16000, totalUni: 45000, label: '★3' },
    { star: 4, addCopies: 2, totalCopies: 7, addUni: 17000, totalUni: 62000, label: '★4' },
    { star: 5, addCopies: 4, totalCopies: 11, addUni: 18000, totalUni: 80000, label: '★5' },
    { star: 6, addCopies: 5, totalCopies: 16, addUni: 19000, totalUni: 99000, label: '★6（满星）' }
  ];

  // 家园锻造铺：使用「织造图谱」定向锻造 5★ 装备的 5 档品阶概率（已核资源 35418184）
  const FORGE_RATES = [
    { score: '不派驻奇波', novice: 25.0, advanced: 32.5, fine: 30.0, epic: 10.0, legendary: 2.5 },
    { score: '奇波 1 分', novice: 23.47, advanced: 33.27, fine: 30.89, epic: 9.90, legendary: 2.48 },
    { score: '奇波 50 分', novice: 8.50, advanced: 36.36, fine: 34.09, epic: 14.07, legendary: 6.99 },
    { score: '奇波 80 分（推荐拐点）', novice: 0.09, advanced: 38.07, fine: 35.87, epic: 16.42, legendary: 9.54 },
    { score: '奇波 100 分（满分）', novice: 0.09, advanced: 37.18, fine: 35.13, epic: 17.01, legendary: 10.60 }
  ];

  // 10 大装备套装（公测 1.0.0.30 正式数值）
  const SETS = [
    {
      id: 'changkong',
      name: '长空协奏',
      has4Star: true,
      tags: ['超限', '印记输出'],
      pc2: '超限强度提高120点',
      pc4: '携带者消耗印记时，自身超限伤害提高8%，持续15秒，可叠加3层。'
    },
    {
      id: 'xingyue',
      name: '星月齐音',
      has4Star: false,
      tags: ['超限', '穿透'],
      pc2: '超限会心率提高8%',
      pc4: '携带者入场时，自身超限强度提高16%，持续30秒；造成超限伤害时，自身防御穿透提高8%，持续15秒。'
    },
    {
      id: 'cangfeng',
      name: '藏锋破势',
      has4Star: false,
      tags: ['双暴', '直伤主C'],
      pc2: '暴击率提高8%',
      pc4: '携带者造成暴击伤害时，自身暴击伤害提高3.5%，持续15秒，可叠加10层。'
    },
    {
      id: 'angyang',
      name: '昂扬巡礼',
      has4Star: true,
      tags: ['攻击', '速切/破防'],
      pc2: '攻击力提高10%',
      pc4: '携带者入场时，自身攻击力提高12%，持续30秒；命中架势被破坏的敌方时，自身攻击力额外提高8%，持续15秒。'
    },
    {
      id: 'xinglv',
      name: '行旅磨锋',
      has4Star: true,
      tags: ['辅助', '全队全伤'],
      pc2: '攻击力提高10%',
      pc4: '携带者施放星鸣技后，全队造成的全属性伤害提高25%，持续30秒。'
    },
    {
      id: 'xianzhen',
      name: '陷阵勇志',
      has4Star: true,
      tags: ['辅助', '全队超限'],
      pc2: '超限强度提高120点',
      pc4: '携带者施放星决技后，全队超限伤害提高20%，持续30秒。'
    },
    {
      id: 'cuifeng',
      name: '摧锋',
      has4Star: true,
      tags: ['破韧', '全队增伤'],
      pc2: '架势破坏效率提高15%',
      pc4: '携带者每次进行普攻或重击时，全队造成的伤害提高2.5%，持续30秒，可叠加6层。'
    },
    {
      id: 'xijian',
      name: '隙间锐影',
      has4Star: false,
      tags: ['破韧', '易伤破防'],
      pc2: '架势破坏效率提高15%',
      pc4: '携带者星鸣技和重击命中时，使敌方架势被破坏效率提高35%，持续30秒。'
    },
    {
      id: 'yushang',
      name: '愈伤的慈悲',
      has4Star: false,
      tags: ['治疗', '加攻辅助'],
      pc2: '治疗加成提高20%',
      pc4: '携带者进行治疗后，受治疗角色攻击力提高15%，持续30秒。'
    },
    {
      id: 'fuzou',
      name: '复奏之章',
      has4Star: false,
      tags: ['充能', '全队循环'],
      pc2: '能量回复增幅提高10%',
      pc4: '携带者施放星鸣技后，全队星决蓄能恢复速度提高20%，持续30秒。'
    }
  ];

  // 全部 5★（96件）与 4★（26件）装备，共 122 件可刷取毕业/过渡装备
  const EQUIPMENTS = [
    // ================= 5★ 武器（16 把） =================
    { id: '破晓之光', name: '破晓之光', rarity: 5, slot: 'weapon', setId: null, element: '光', mainStat: '攻击% + 光属性伤害增幅', icon: './assets/equips/1467911.webp' },
    { id: '暗华缭乱', name: '暗华缭乱', rarity: 5, slot: 'weapon', setId: null, element: '暗', mainStat: '攻击% + 暗属性伤害增幅', icon: './assets/equips/1468011.webp' },
    { id: '旷野烈阳', name: '旷野烈阳', rarity: 5, slot: 'weapon', setId: null, element: '火', mainStat: '攻击% + 火属性伤害增幅', icon: './assets/equips/1468111.webp' },
    { id: '峰折川断', name: '峰折川断', rarity: 5, slot: 'weapon', setId: null, element: '地', mainStat: '攻击% + 地属性伤害增幅', icon: './assets/equips/1468211.webp' },
    { id: '潮鸣之声', name: '潮鸣之声', rarity: 5, slot: 'weapon', setId: null, element: '水', mainStat: '攻击% + 水属性伤害增幅', icon: './assets/equips/1468311.webp' },
    { id: '云啸风吟', name: '云啸风吟', rarity: 5, slot: 'weapon', setId: null, element: '风', mainStat: '攻击% + 风属性伤害增幅', icon: './assets/equips/1468611.webp' },
    { id: '凌空', name: '凌空', rarity: 5, slot: 'weapon', setId: null, element: '冰', mainStat: '攻击% + 冰属性伤害增幅', icon: './assets/equips/1469611.webp' },
    { id: '迅霆断岳', name: '迅霆断岳', rarity: 5, slot: 'weapon', setId: null, element: '雷', mainStat: '能量回复增幅% + 雷属性伤害增幅', icon: './assets/equips/1468411.webp' },
    { id: '不熄的炎光', name: '不熄的炎光', rarity: 5, slot: 'weapon', setId: null, element: '火', mainStat: '能量回复增幅% + 火属性伤害增幅', icon: './assets/equips/1468711.webp' },
    { id: '古木之谕', name: '古木之谕', rarity: 5, slot: 'weapon', setId: null, element: '木', mainStat: '能量回复增幅% + 木属性伤害增幅', icon: './assets/equips/1469011.webp' },
    { id: '辉光裂痕', name: '辉光裂痕', rarity: 5, slot: 'weapon', setId: null, element: '光', mainStat: '能量回复增幅% + 光属性伤害增幅', icon: './assets/equips/1469111.webp' },
    { id: '潮汐圣典', name: '潮汐圣典', rarity: 5, slot: 'weapon', setId: null, element: '水', mainStat: '能量回复增幅% + 水属性伤害增幅', icon: './assets/equips/1469211.webp' },
    { id: '无瑕重刃', name: '无瑕重刃', rarity: 5, slot: 'weapon', setId: null, element: '无', mainStat: '能量回复增幅% + 无属性伤害增幅', icon: './assets/equips/1469311.webp' },
    { id: '雷殛', name: '雷殛', rarity: 5, slot: 'weapon', setId: null, element: '雷', mainStat: '超限强度 + 雷属性伤害增幅', icon: './assets/equips/1468511.webp' },
    { id: '霜雪万年', name: '霜雪万年', rarity: 5, slot: 'weapon', setId: null, element: '冰', mainStat: '超限强度 + 冰属性伤害增幅', icon: './assets/equips/1468811.webp' },
    { id: '无光低语', name: '无光低语', rarity: 5, slot: 'weapon', setId: null, element: '暗', mainStat: '超限强度 + 暗属性伤害增幅', icon: './assets/equips/1468911.webp' },

    // ================= 4★ 武器（6 把） =================
    { id: '承启黎明', name: '承启黎明', rarity: 4, slot: 'weapon', setId: null, element: null, mainStat: '暴击率 + 攻击', icon: './assets/equips/1372111.webp' },
    { id: '燃铁之响', name: '燃铁之响', rarity: 4, slot: 'weapon', setId: null, element: null, mainStat: '暴击伤害 + 攻击', icon: './assets/equips/1372211.webp' },
    { id: '裂空之击', name: '裂空之击', rarity: 4, slot: 'weapon', setId: null, element: null, mainStat: '超限强度 + 攻击', icon: './assets/equips/1372311.webp' },
    { id: '逐风惊岚', name: '逐风惊岚', rarity: 4, slot: 'weapon', setId: null, element: null, mainStat: '超限会心率 + 攻击', icon: './assets/equips/1372411.webp' },
    { id: '深庭箴言', name: '深庭箴言', rarity: 4, slot: 'weapon', setId: null, element: null, mainStat: '能量回复增幅% + 攻击', icon: './assets/equips/1372511.webp' },
    { id: '洪流之怒', name: '洪流之怒', rarity: 4, slot: 'weapon', setId: null, element: null, mainStat: '攻击% + 攻击', icon: './assets/equips/1372611.webp' },

    // ================= 5★ 套装：长空协奏 =================
    { id: '星云同声', name: '星云同声', rarity: 5, slot: 'top', setId: 'changkong', element: null, mainStat: '生命', icon: './assets/equips/1460111.webp' },
    { id: '心之回响', name: '心之回响', rarity: 5, slot: 'bottom', setId: 'changkong', element: null, mainStat: '防御', icon: './assets/equips/1460211.webp' },
    { id: '赤焰融星', name: '赤焰融星', rarity: 5, slot: 'earring', setId: 'changkong', element: '火', mainStat: '攻击% + 火属性伤害增幅', icon: './assets/equips/1460411.webp' },
    { id: '翠华响', name: '翠华响', rarity: 5, slot: 'earring', setId: 'changkong', element: '风', mainStat: '攻击% + 风属性伤害增幅', icon: './assets/equips/1460511.webp' },
    { id: '火华之绽', name: '火华之绽', rarity: 5, slot: 'ring', setId: 'changkong', element: '火', mainStat: '超限强度 + 火属性伤害增幅', icon: './assets/equips/1460711.webp' },
    { id: '琉璃卷云', name: '琉璃卷云', rarity: 5, slot: 'ring', setId: 'changkong', element: '风', mainStat: '超限强度 + 风属性伤害增幅', icon: './assets/equips/1460811.webp' },

    // ================= 5★ 套装：星月齐音 =================
    { id: '巡星之风', name: '巡星之风', rarity: 5, slot: 'top', setId: 'xingyue', element: null, mainStat: '生命', icon: './assets/equips/1460911.webp' },
    { id: '齐律之履', name: '齐律之履', rarity: 5, slot: 'bottom', setId: 'xingyue', element: null, mainStat: '防御', icon: './assets/equips/1461011.webp' },
    { id: '逐霆猎响', name: '逐霆猎响', rarity: 5, slot: 'earring', setId: 'xingyue', element: '雷', mainStat: '超限强度 + 雷属性伤害增幅', icon: './assets/equips/1461111.webp' },
    { id: '寒月坠枝', name: '寒月坠枝', rarity: 5, slot: 'earring', setId: 'xingyue', element: '冰', mainStat: '超限强度 + 冰属性伤害增幅', icon: './assets/equips/1461211.webp' },
    { id: '静聆森音', name: '静聆森音', rarity: 5, slot: 'earring', setId: 'xingyue', element: '风', mainStat: '超限强度 + 风属性伤害增幅', icon: './assets/equips/1461311.webp' },
    { id: '雷羽疾歌', name: '雷羽疾歌', rarity: 5, slot: 'ring', setId: 'xingyue', element: '雷', mainStat: '技能冷却减免% + 雷属性伤害增幅', icon: './assets/equips/1461411.webp' },
    { id: '冰河骤断', name: '冰河骤断', rarity: 5, slot: 'ring', setId: 'xingyue', element: '冰', mainStat: '技能冷却减免% + 冰属性伤害增幅', icon: './assets/equips/1461511.webp' },
    { id: '绿野风吟', name: '绿野风吟', rarity: 5, slot: 'ring', setId: 'xingyue', element: '风', mainStat: '技能冷却减免% + 风属性伤害增幅', icon: './assets/equips/1461611.webp' },

    // ================= 5★ 套装：藏锋破势 =================
    { id: '勇者的锐意', name: '勇者的锐意', rarity: 5, slot: 'top', setId: 'cangfeng', element: null, mainStat: '生命', icon: './assets/equips/1461711.webp' },
    { id: '勇者的篇章', name: '勇者的篇章', rarity: 5, slot: 'bottom', setId: 'cangfeng', element: null, mainStat: '防御', icon: './assets/equips/1461811.webp' },
    { id: '曙光坠临', name: '曙光坠临', rarity: 5, slot: 'earring', setId: 'cangfeng', element: '光', mainStat: '攻击% + 光属性伤害增幅', icon: './assets/equips/1461911.webp' },
    { id: '彼岸之影', name: '彼岸之影', rarity: 5, slot: 'earring', setId: 'cangfeng', element: '暗', mainStat: '攻击% + 暗属性伤害增幅', icon: './assets/equips/1462011.webp' },
    { id: '耀阳的征途', name: '耀阳的征途', rarity: 5, slot: 'earring', setId: 'cangfeng', element: '火', mainStat: '攻击% + 火属性伤害增幅', icon: './assets/equips/1462111.webp' },
    { id: '晨星将升', name: '晨星将升', rarity: 5, slot: 'ring', setId: 'cangfeng', element: '光', mainStat: '暴击伤害 + 光属性伤害增幅', icon: './assets/equips/1462211.webp' },
    { id: '散月之华', name: '散月之华', rarity: 5, slot: 'ring', setId: 'cangfeng', element: '暗', mainStat: '暴击伤害 + 暗属性伤害增幅', icon: './assets/equips/1462311.webp' },
    { id: '灼热的长路', name: '灼热的长路', rarity: 5, slot: 'ring', setId: 'cangfeng', element: '火', mainStat: '暴击伤害 + 火属性伤害增幅', icon: './assets/equips/1462411.webp' },

    // ================= 5★ 套装：昂扬巡礼 =================
    { id: '扬戈之意', name: '扬戈之意', rarity: 5, slot: 'top', setId: 'angyang', element: null, mainStat: '生命', icon: './assets/equips/1462511.webp' },
    { id: '凯行之声', name: '凯行之声', rarity: 5, slot: 'bottom', setId: 'angyang', element: null, mainStat: '防御', icon: './assets/equips/1462611.webp' },
    { id: '石心', name: '石心', rarity: 5, slot: 'earring', setId: 'angyang', element: '地', mainStat: '暴击伤害 + 地属性伤害增幅', icon: './assets/equips/1462711.webp' },
    { id: '宵时见花', name: '宵时见花', rarity: 5, slot: 'earring', setId: 'angyang', element: '暗', mainStat: '暴击伤害 + 暗属性伤害增幅', icon: './assets/equips/1462811.webp' },
    { id: '雷唳九霄', name: '雷唳九霄', rarity: 5, slot: 'earring', setId: 'angyang', element: '雷', mainStat: '暴击伤害 + 雷属性伤害增幅', icon: './assets/equips/1462911.webp' },
    { id: '山骨', name: '山骨', rarity: 5, slot: 'ring', setId: 'angyang', element: '地', mainStat: '能量回复增幅% + 地属性伤害增幅', icon: './assets/equips/1463011.webp' },
    { id: '宵时见月', name: '宵时见月', rarity: 5, slot: 'ring', setId: 'angyang', element: '暗', mainStat: '能量回复增幅% + 暗属性伤害增幅', icon: './assets/equips/1463111.webp' },
    { id: '震霆击日', name: '震霆击日', rarity: 5, slot: 'ring', setId: 'angyang', element: '雷', mainStat: '能量回复增幅% + 雷属性伤害增幅', icon: './assets/equips/1463211.webp' },

    // ================= 5★ 套装：行旅磨锋 =================
    { id: '战风盈身', name: '战风盈身', rarity: 5, slot: 'top', setId: 'xinglv', element: null, mainStat: '生命', icon: './assets/equips/1467311.webp' },
    { id: '战意征痕', name: '战意征痕', rarity: 5, slot: 'bottom', setId: 'xinglv', element: null, mainStat: '防御', icon: './assets/equips/1467411.webp' },
    { id: '惊涛拍壁', name: '惊涛拍壁', rarity: 5, slot: 'earring', setId: 'xinglv', element: '水', mainStat: '生命% + 水属性伤害增幅', icon: './assets/equips/1467511.webp' },
    { id: '负岳之印', name: '负岳之印', rarity: 5, slot: 'earring', setId: 'xinglv', element: '地', mainStat: '防御% + 地属性伤害增幅', icon: './assets/equips/1467611.webp' },
    { id: '巨浪击天', name: '巨浪击天', rarity: 5, slot: 'ring', setId: 'xinglv', element: '水', mainStat: '能量回复增幅% + 水属性伤害增幅', icon: './assets/equips/1467711.webp' },
    { id: '磐途遗痕', name: '磐途遗痕', rarity: 5, slot: 'ring', setId: 'xinglv', element: '地', mainStat: '能量回复增幅% + 地属性伤害增幅', icon: './assets/equips/1467811.webp' },

    // ================= 5★ 套装：陷阵勇志 =================
    { id: '归律之诗', name: '归律之诗', rarity: 5, slot: 'top', setId: 'xianzhen', element: null, mainStat: '生命', icon: './assets/equips/1464911.webp' },
    { id: '归律之音', name: '归律之音', rarity: 5, slot: 'bottom', setId: 'xianzhen', element: null, mainStat: '防御', icon: './assets/equips/1465011.webp' },
    { id: '裂隙', name: '裂隙', rarity: 5, slot: 'earring', setId: 'xianzhen', element: '雷', mainStat: '破韧值 + 雷属性伤害增幅', icon: './assets/equips/1460311.webp' },
    { id: '陨霜之花', name: '陨霜之花', rarity: 5, slot: 'earring', setId: 'xianzhen', element: '冰', mainStat: '破韧值 + 冰属性伤害增幅', icon: './assets/equips/1465111.webp' },
    { id: '灼长空', name: '灼长空', rarity: 5, slot: 'earring', setId: 'xianzhen', element: '火', mainStat: '破韧值 + 火属性伤害增幅', icon: './assets/equips/1465211.webp' },
    { id: '光之颂歌', name: '光之颂歌', rarity: 5, slot: 'earring', setId: 'xianzhen', element: '光', mainStat: '破韧值 + 光属性伤害增幅', icon: './assets/equips/1465311.webp' },
    { id: '森与风的盟约', name: '森与风的盟约', rarity: 5, slot: 'earring', setId: 'xianzhen', element: '风', mainStat: '破韧值 + 风属性伤害增幅', icon: './assets/equips/1465411.webp' },
    { id: '锐利之心', name: '锐利之心', rarity: 5, slot: 'earring', setId: 'xianzhen', element: '无', mainStat: '攻击% + 无属性伤害增幅', icon: './assets/equips/1469411.webp' },
    { id: '碎星', name: '碎星', rarity: 5, slot: 'ring', setId: 'xianzhen', element: '雷', mainStat: '能量回复增幅% + 雷属性伤害增幅', icon: './assets/equips/1460611.webp' },
    { id: '碎雪之晶', name: '碎雪之晶', rarity: 5, slot: 'ring', setId: 'xianzhen', element: '冰', mainStat: '能量回复增幅% + 冰属性伤害增幅', icon: './assets/equips/1465511.webp' },
    { id: '炽天穹', name: '炽天穹', rarity: 5, slot: 'ring', setId: 'xianzhen', element: '火', mainStat: '能量回复增幅% + 火属性伤害增幅', icon: './assets/equips/1465611.webp' },
    { id: '光之祷告', name: '光之祷告', rarity: 5, slot: 'ring', setId: 'xianzhen', element: '光', mainStat: '能量回复增幅% + 光属性伤害增幅', icon: './assets/equips/1465711.webp' },
    { id: '林间祈语', name: '林间祈语', rarity: 5, slot: 'ring', setId: 'xianzhen', element: '风', mainStat: '能量回复增幅% + 风属性伤害增幅', icon: './assets/equips/1465811.webp' },
    { id: '英勇守望', name: '英勇守望', rarity: 5, slot: 'ring', setId: 'xianzhen', element: '无', mainStat: '能量回复增幅% + 无属性伤害增幅', icon: './assets/equips/1469511.webp' },

    // ================= 5★ 套装：摧锋 =================
    { id: '破阻长歌', name: '破阻长歌', rarity: 5, slot: 'top', setId: 'cuifeng', element: null, mainStat: '生命', icon: './assets/equips/1463311.webp' },
    { id: '破风之锋', name: '破风之锋', rarity: 5, slot: 'bottom', setId: 'cuifeng', element: null, mainStat: '防御', icon: './assets/equips/1463411.webp' },
    { id: '乘风巡空', name: '乘风巡空', rarity: 5, slot: 'earring', setId: 'cuifeng', element: '风', mainStat: '攻击% + 风属性伤害增幅', icon: './assets/equips/1463511.webp' },
    { id: '冥夜碎魂', name: '冥夜碎魂', rarity: 5, slot: 'earring', setId: 'cuifeng', element: '暗', mainStat: '攻击% + 暗属性伤害增幅', icon: './assets/equips/1463611.webp' },
    { id: '落雷的裁决', name: '落雷的裁决', rarity: 5, slot: 'earring', setId: 'cuifeng', element: '雷', mainStat: '攻击% + 雷属性伤害增幅', icon: './assets/equips/1463711.webp' },
    { id: '乘风长行', name: '乘风长行', rarity: 5, slot: 'ring', setId: 'cuifeng', element: '风', mainStat: '能量回复增幅% + 风属性伤害增幅', icon: './assets/equips/1463811.webp' },
    { id: '冥夜摧心', name: '冥夜摧心', rarity: 5, slot: 'ring', setId: 'cuifeng', element: '暗', mainStat: '能量回复增幅% + 暗属性伤害增幅', icon: './assets/equips/1464011.webp' },
    { id: '惊霆的判罚', name: '惊霆的判罚', rarity: 5, slot: 'ring', setId: 'cuifeng', element: '雷', mainStat: '能量回复增幅% + 雷属性伤害增幅', icon: './assets/equips/1463911.webp' },

    // ================= 5★ 套装：隙间锐影 =================
    { id: '青霄决意', name: '青霄决意', rarity: 5, slot: 'top', setId: 'xijian', element: null, mainStat: '生命', icon: './assets/equips/1464111.webp' },
    { id: '青霄奏鸣', name: '青霄奏鸣', rarity: 5, slot: 'bottom', setId: 'xijian', element: null, mainStat: '防御', icon: './assets/equips/1464211.webp' },
    { id: '深葬之渊', name: '深葬之渊', rarity: 5, slot: 'earring', setId: 'xijian', element: '水', mainStat: '破韧值 + 水属性伤害增幅', icon: './assets/equips/1464311.webp' },
    { id: '幽月印', name: '幽月印', rarity: 5, slot: 'earring', setId: 'xijian', element: '地', mainStat: '破韧值 + 地属性伤害增幅', icon: './assets/equips/1464411.webp' },
    { id: '日灼荒路', name: '日灼荒路', rarity: 5, slot: 'earring', setId: 'xijian', element: '火', mainStat: '破韧值 + 火属性伤害增幅', icon: './assets/equips/1464511.webp' },
    { id: '沉溺之崖', name: '沉溺之崖', rarity: 5, slot: 'ring', setId: 'xijian', element: '水', mainStat: '攻击% + 水属性伤害增幅', icon: './assets/equips/1464611.webp' },
    { id: '寒日照', name: '寒日照', rarity: 5, slot: 'ring', setId: 'xijian', element: '地', mainStat: '攻击% + 地属性伤害增幅', icon: './assets/equips/1464711.webp' },
    { id: '赤痕余烬', name: '赤痕余烬', rarity: 5, slot: 'ring', setId: 'xijian', element: '火', mainStat: '攻击% + 火属性伤害增幅', icon: './assets/equips/1464811.webp' },

    // ================= 5★ 套装：愈伤的慈悲 =================
    { id: '树海之荫', name: '树海之荫', rarity: 5, slot: 'top', setId: 'yushang', element: null, mainStat: '生命', icon: './assets/equips/1465911.webp' },
    { id: '朝露之嬉', name: '朝露之嬉', rarity: 5, slot: 'bottom', setId: 'yushang', element: null, mainStat: '防御', icon: './assets/equips/1466011.webp' },
    { id: '涌泉之礼', name: '涌泉之礼', rarity: 5, slot: 'earring', setId: 'yushang', element: '水', mainStat: '治疗加成% + 水属性伤害增幅', icon: './assets/equips/1466111.webp' },
    { id: '树海同契', name: '树海同契', rarity: 5, slot: 'earring', setId: 'yushang', element: '木', mainStat: '治疗加成% + 木属性伤害增幅', icon: './assets/equips/1466211.webp' },
    { id: '圣辉回响', name: '圣辉回响', rarity: 5, slot: 'earring', setId: 'yushang', element: '光', mainStat: '治疗加成% + 光属性伤害增幅', icon: './assets/equips/1466311.webp' },
    { id: '涟漪不息', name: '涟漪不息', rarity: 5, slot: 'ring', setId: 'yushang', element: '水', mainStat: '技能冷却减免% + 水属性伤害增幅', icon: './assets/equips/1466411.webp' },
    { id: '青藤礼赞', name: '青藤礼赞', rarity: 5, slot: 'ring', setId: 'yushang', element: '木', mainStat: '技能冷却减免% + 木属性伤害增幅', icon: './assets/equips/1466511.webp' },
    { id: '圣辉恩祝', name: '圣辉恩祝', rarity: 5, slot: 'ring', setId: 'yushang', element: '光', mainStat: '技能冷却减免% + 光属性伤害增幅', icon: './assets/equips/1466611.webp' },

    // ================= 5★ 套装：复奏之章 =================
    { id: '星息流转', name: '星息流转', rarity: 5, slot: 'top', setId: 'fuzou', element: null, mainStat: '生命', icon: './assets/equips/1466711.webp' },
    { id: '星息之光', name: '星息之光', rarity: 5, slot: 'bottom', setId: 'fuzou', element: null, mainStat: '防御', icon: './assets/equips/1466811.webp' },
    { id: '翠之息', name: '翠之息', rarity: 5, slot: 'earring', setId: 'fuzou', element: '木', mainStat: '生命% + 木属性伤害增幅', icon: './assets/equips/1466911.webp' },
    { id: '日月轮转', name: '日月轮转', rarity: 5, slot: 'earring', setId: 'fuzou', element: '光', mainStat: '生命% + 光属性伤害增幅', icon: './assets/equips/1467011.webp' },
    { id: '青之生', name: '青之生', rarity: 5, slot: 'ring', setId: 'fuzou', element: '木', mainStat: '能量回复增幅% + 木属性伤害增幅', icon: './assets/equips/1467111.webp' },
    { id: '星河回澜', name: '星河回澜', rarity: 5, slot: 'ring', setId: 'fuzou', element: '光', mainStat: '能量回复增幅% + 光属性伤害增幅', icon: './assets/equips/1467211.webp' },

    // ================= 4★ 套装部件（5 套 × 4 部位 = 20 件） =================
    { id: '流光之音', name: '流光之音', rarity: 4, slot: 'top', setId: 'changkong', element: null, mainStat: '生命', icon: './assets/equips/1370111.webp' },
    { id: '流光和鸣', name: '流光和鸣', rarity: 4, slot: 'bottom', setId: 'changkong', element: null, mainStat: '防御', icon: './assets/equips/1370211.webp' },
    { id: '望月之芳', name: '望月之芳', rarity: 4, slot: 'earring', setId: 'changkong', element: null, mainStat: '紫色通用耳环', icon: './assets/equips/1370311.webp' },
    { id: '青流华', name: '青流华', rarity: 4, slot: 'ring', setId: 'changkong', element: null, mainStat: '紫色通用戒指', icon: './assets/equips/1370411.webp' },

    { id: '出征者的决意', name: '出征者的决意', rarity: 4, slot: 'top', setId: 'angyang', element: null, mainStat: '生命', icon: './assets/equips/1370511.webp' },
    { id: '出征者的战歌', name: '出征者的战歌', rarity: 4, slot: 'bottom', setId: 'angyang', element: null, mainStat: '防御', icon: './assets/equips/1370611.webp' },
    { id: '截岳力', name: '截岳力', rarity: 4, slot: 'earring', setId: 'angyang', element: null, mainStat: '紫色通用耳环', icon: './assets/equips/1370711.webp' },
    { id: '断河劲', name: '断河劲', rarity: 4, slot: 'ring', setId: 'angyang', element: null, mainStat: '紫色通用戒指', icon: './assets/equips/1370811.webp' },

    { id: '未竟的征途', name: '未竟的征途', rarity: 4, slot: 'top', setId: 'xinglv', element: null, mainStat: '生命', icon: './assets/equips/1371711.webp' },
    { id: '未尽的荒路', name: '未尽的荒路', rarity: 4, slot: 'bottom', setId: 'xinglv', element: null, mainStat: '防御', icon: './assets/equips/1371811.webp' },
    { id: '激流', name: '激流', rarity: 4, slot: 'earring', setId: 'xinglv', element: null, mainStat: '紫色通用耳环', icon: './assets/equips/1371911.webp' },
    { id: '汹潮', name: '汹潮', rarity: 4, slot: 'ring', setId: 'xinglv', element: null, mainStat: '紫色通用戒指', icon: './assets/equips/1372011.webp' },

    { id: '先驱之旗', name: '先驱之旗', rarity: 4, slot: 'top', setId: 'xianzhen', element: null, mainStat: '生命', icon: './assets/equips/1371311.webp' },
    { id: '决战之心', name: '决战之心', rarity: 4, slot: 'bottom', setId: 'xianzhen', element: null, mainStat: '防御', icon: './assets/equips/1371411.webp' },
    { id: '朝雾蒸', name: '朝雾蒸', rarity: 4, slot: 'earring', setId: 'xianzhen', element: null, mainStat: '紫色通用耳环', icon: './assets/equips/1371511.webp' },
    { id: '云霞涌', name: '云霞涌', rarity: 4, slot: 'ring', setId: 'xianzhen', element: null, mainStat: '紫色通用戒指', icon: './assets/equips/1371611.webp' },

    { id: '破晓序曲', name: '破晓序曲', rarity: 4, slot: 'top', setId: 'cuifeng', element: null, mainStat: '生命', icon: './assets/equips/1370911.webp' },
    { id: '夜幕终曲', name: '夜幕终曲', rarity: 4, slot: 'bottom', setId: 'cuifeng', element: null, mainStat: '防御', icon: './assets/equips/1371011.webp' },
    { id: '断空印记', name: '断空印记', rarity: 4, slot: 'earring', setId: 'cuifeng', element: null, mainStat: '紫色通用耳环', icon: './assets/equips/1371111.webp' },
    { id: '鸣霆余烬', name: '鸣霆余烬', rarity: 4, slot: 'ring', setId: 'cuifeng', element: null, mainStat: '紫色通用戒指', icon: './assets/equips/1371211.webp' }
  ];

  // 全部 10 组配对核心副本（10 装备副本 + 10 常规危机讨伐）+ 2 突发危机讨伐
  const BASE_PAIRS = [
    {
      pairId: 'p01',
      equipName: '苍雷之卫',
      crisisLv80: '外围清扫',
      crisisLv70: '像样的猎物',
      boss: '巨刺凶鸟',
      top5: '勇者的锐意',
      bottom5: '破风之锋',
      earrings5: ['乘风巡空', '冥夜碎魂', '落雷的裁决'],
      rings5: ['晨星将升', '散月之华', '灼热的长路'],
      weapons5: ['雷殛', '旷野烈阳'],
      top4: '出征者的决意',
      bottom4: '夜幕终曲',
      earring4: '断空印记',
      ring4: '断河劲',
      weapons4: ['裂空之击', '逐风惊岚']
    },
    {
      pairId: 'p02',
      equipName: '常青之庇',
      crisisLv80: '顺便采点草',
      crisisLv70: '前段勘路',
      boss: '角斗蜥',
      top5: '破阻长歌',
      bottom5: '勇者的篇章',
      earrings5: ['曙光坠临', '彼岸之影', '耀阳的征途'],
      rings5: ['乘风长行', '惊霆的判罚', '冥夜摧心'],
      weapons5: ['古木之谕', '凌空'],
      top4: '破晓序曲',
      bottom4: '出征者的战歌',
      earring4: '截岳力',
      ring4: '鸣霆余烬',
      weapons4: ['承启黎明', '燃铁之响']
    },
    {
      pairId: 'p03',
      equipName: '长风之护',
      crisisLv80: '拿蝶练手',
      crisisLv70: '……能不能留几只',
      boss: '森彩灵蝶',
      top5: '扬戈之意',
      bottom5: '青霄奏鸣',
      earrings5: ['深葬之渊', '幽月印', '日灼荒路'],
      rings5: ['山骨', '宵时见月', '震霆击日'],
      weapons5: ['云啸风吟', '辉光裂痕'],
      top4: '出征者的决意',
      bottom4: '夜幕终曲',
      earring4: '断空印记',
      ring4: '断河劲',
      weapons4: ['深庭箴言', '洪流之怒']
    },
    {
      pairId: 'p04',
      equipName: '日月之捍',
      crisisLv80: '太烫了，但我想吃',
      crisisLv70: '影响训练',
      boss: '兰香子',
      top5: '青霄决意',
      bottom5: '凯行之声',
      earrings5: ['石心', '宵时见花', '雷唳九霄'],
      rings5: ['沉溺之崖', '寒日照', '赤痕余烬'],
      weapons5: ['潮汐圣典', '无光低语'],
      top4: '破晓序曲',
      bottom4: '出征者的战歌',
      earring4: '截岳力',
      ring4: '鸣霆余烬',
      weapons4: ['裂空之击', '逐风惊岚']
    },
    {
      pairId: 'p05',
      equipName: '厚岩之盾',
      crisisLv80: '……本来想捡海草',
      crisisLv70: '谁准你们乱跑',
      boss: '铁鬃霸主',
      top5: '星云同声',
      bottom5: '朝露之嬉',
      earrings5: ['涌泉之礼', '树海同契', '圣辉回响'],
      rings5: ['火华之绽', '琉璃卷云'],
      weapons5: ['无瑕重刃', '迅霆断岳'],
      top4: '流光之音',
      bottom4: '决战之心',
      earring4: '朝雾蒸',
      ring4: '青流华',
      weapons4: ['承启黎明', '燃铁之响']
    },
    {
      pairId: 'p06',
      equipName: '烈炎之佑',
      crisisLv80: '别怪我没拦着',
      crisisLv70: '机会难得',
      boss: '凶化雷冠牦',
      top5: '树海之荫',
      bottom5: '心之回响',
      earrings5: ['赤焰融星', '翠华响'],
      rings5: ['涟漪不息', '青藤礼赞', '圣辉恩祝'],
      weapons5: ['潮汐圣典', '辉光裂痕'],
      top4: '先驱之旗',
      bottom4: '流光和鸣',
      earring4: '望月之芳',
      ring4: '云霞涌',
      weapons4: ['深庭箴言', '洪流之怒']
    },
    {
      pairId: 'p07',
      equipName: '湍流之守',
      crisisLv80: '暗焰兽太坏了',
      crisisLv70: '太多光点',
      boss: '暗焰兽',
      top5: '巡星之风',
      bottom5: '星息之光',
      earrings5: ['翠之息', '日月轮转'],
      rings5: ['雷羽疾歌', '冰河骤断', '绿野风吟'],
      weapons5: ['旷野烈阳', '峰折川断'],
      top4: '流光之音',
      bottom4: '未尽的荒路',
      earring4: '激流',
      ring4: '青流华',
      weapons4: ['裂空之击', '逐风惊岚']
    },
    {
      pairId: 'p08',
      equipName: '严寒之屏',
      crisisLv80: '白费了阳光',
      crisisLv70: '按照书上所说',
      boss: '灾陨者',
      top5: '星息流转',
      bottom5: '齐律之履',
      earrings5: ['逐霆猎响', '寒月坠枝', '静聆森音'],
      rings5: ['青之生', '星河回澜'],
      weapons5: ['霜雪万年', '不熄的炎光'],
      top4: '未竟的征途',
      bottom4: '流光和鸣',
      earring4: '望月之芳',
      ring4: '汹潮',
      weapons4: ['承启黎明', '燃铁之响']
    },
    {
      pairId: 'p09',
      equipName: '急炽之御',
      crisisLv80: '卷土重来',
      crisisLv70: '我就是笑了它一下',
      boss: '阿玛尔蒂亚',
      top5: '归律之诗',
      bottom5: '战意征痕',
      earrings5: ['惊涛拍壁', '负岳之印', '裂隙', '锐利之心'],
      rings5: ['碎雪之晶', '炽天穹', '光之祷告', '林间祈语'],
      weapons5: ['暗华缭乱', '破晓之光'],
      top4: '先驱之旗',
      bottom4: '未尽的荒路',
      earring4: '激流',
      ring4: '云霞涌',
      weapons4: ['深庭箴言', '洪流之怒']
    },
    {
      pairId: 'p10',
      equipName: '丘薮之陲',
      crisisLv80: '别惊扰太多',
      crisisLv70: '安静处理',
      boss: '柯瑞夏',
      top5: '战风盈身',
      bottom5: '归律之音',
      earrings5: ['陨霜之花', '灼长空', '光之颂歌', '森与风的盟约'],
      rings5: ['巨浪击天', '磐途遗痕', '碎星', '英勇守望'],
      weapons5: ['古木之谕', '潮鸣之声'],
      top4: '未竟的征途',
      bottom4: '决战之心',
      earring4: '朝雾蒸',
      ring4: '汹潮',
      weapons4: ['深庭箴言', '洪流之怒']
    }
  ];

  // 构建 22 个完整副本对象（10 装备副本 + 10 常规危机讨伐 + 2 突发危机讨伐）
  // 掉落位概率严格遵循客户端 1.0.0.30 公式：
  // - Lv.80: 5★ Slot1 = baseWeight, Slot2/3 = baseWeight * 0.16 (总期望 = baseWeight * 1.32)
  //          4★ Slot2/3 = base4Weight * 0.84 (共 2 位，总期望 = base4Weight * 1.68)
  // - Lv.70: 5★ Slot1/2/3 = baseWeight * 0.16 (总期望 = baseWeight * 0.48)
  //          4★ Slot1/2/3 = base4Weight * 0.84 (共 3 位，总期望 = base4Weight * 2.52)
  function buildDungeons() {
    const list = [];

    BASE_PAIRS.forEach((p) => {
      // 1. 装备副本（体力 ×40）
      const equipDrops = {};
      equipDrops[p.top5] = { weight5: 0.25, rarity: 5, category: 'top' };
      equipDrops[p.bottom5] = { weight5: 0.25, rarity: 5, category: 'bottom' };
      p.earrings5.forEach((id) => {
        equipDrops[id] = { weight5: 0.15 / p.earrings5.length, rarity: 5, category: 'earring', poolSize: p.earrings5.length };
      });
      p.rings5.forEach((id) => {
        equipDrops[id] = { weight5: 0.15 / p.rings5.length, rarity: 5, category: 'ring', poolSize: p.rings5.length };
      });
      p.weapons5.forEach((id) => {
        equipDrops[id] = { weight5: 0.10, rarity: 5, category: 'weapon', poolSize: 2 };
      });
      // 4★ 散件（6 件固定大类权重：上 25% / 下 25% / 耳 15% / 戒 15% / 武器 10%×2）
      equipDrops[p.top4] = { weight4: 0.25, rarity: 4, category: 'top' };
      equipDrops[p.bottom4] = { weight4: 0.25, rarity: 4, category: 'bottom' };
      equipDrops[p.earring4] = { weight4: 0.15, rarity: 4, category: 'earring' };
      equipDrops[p.ring4] = { weight4: 0.15, rarity: 4, category: 'ring' };
      p.weapons4.forEach((id) => {
        equipDrops[id] = { weight4: 0.10, rarity: 4, category: 'weapon' };
      });

      list.push({
        id: 'eq_' + p.pairId,
        pairId: p.pairId,
        type: 'equip',
        typeLabel: '装备副本',
        costLabel: '体力 ×40',
        costType: 'stamina',
        costAmount: 40,
        name: p.equipName,
        subName: '材料副本 · 武备获取',
        boss: null,
        pairedDungeonId: 'cr_' + p.pairId,
        pairedName: p.crisisLv80,
        lv80Label: `${p.equipName} · 难度Ⅴ (Lv.80)`,
        lv70Label: `${p.equipName} · 难度Ⅳ (Lv.70)`,
        earringPoolSize: p.earrings5.length,
        ringPoolSize: p.rings5.length,
        drops: equipDrops
      });

      // 2. 常规危机讨伐（晶钥石 ×1，仅掉耳环、戒指、武器）
      const crisisDrops = {};
      p.earrings5.forEach((id) => {
        crisisDrops[id] = { weight5: 0.40 / p.earrings5.length, rarity: 5, category: 'earring', poolSize: p.earrings5.length };
      });
      p.rings5.forEach((id) => {
        crisisDrops[id] = { weight5: 0.40 / p.rings5.length, rarity: 5, category: 'ring', poolSize: p.rings5.length };
      });
      p.weapons5.forEach((id) => {
        crisisDrops[id] = { weight5: 0.10, rarity: 5, category: 'weapon', poolSize: 2 };
      });
      // 4★ 散件（耳环 40%、戒指 40%、武器 10%×2 → ×0.84 = 33.6% / 33.6% / 8.4%×2）
      crisisDrops[p.earring4] = { weight4: 0.40, rarity: 4, category: 'earring' };
      crisisDrops[p.ring4] = { weight4: 0.40, rarity: 4, category: 'ring' };
      p.weapons4.forEach((id) => {
        crisisDrops[id] = { weight4: 0.10, rarity: 4, category: 'weapon' };
      });

      list.push({
        id: 'cr_' + p.pairId,
        pairId: p.pairId,
        type: 'crisis',
        typeLabel: '常规危机讨伐',
        costLabel: '晶钥石 ×1',
        costType: 'key',
        costAmount: 1,
        name: p.crisisLv80,
        lv70Name: p.crisisLv70,
        subName: `新芽山谷 · 首领：${p.boss}`,
        boss: p.boss,
        pairedDungeonId: 'eq_' + p.pairId,
        pairedName: p.equipName,
        lv80Label: `${p.crisisLv80} · 难度6 (Lv.80)`,
        lv70Label: `${p.crisisLv70} · 难度5 (Lv.70)`,
        earringPoolSize: p.earrings5.length,
        ringPoolSize: p.rings5.length,
        drops: crisisDrops
      });
    });

    // 3. 突发危机讨伐 · 耳环专池（铁鬃霸主，异辉晶钥石 ×1）
    const allEarrings5 = EQUIPMENTS.filter((e) => e.rarity === 5 && e.slot === 'earring').map((e) => e.id);
    const allRings5 = EQUIPMENTS.filter((e) => e.rarity === 5 && e.slot === 'ring').map((e) => e.id);
    const suddenEarringWeapons5 = ['破晓之光', '暗华缭乱', '旷野烈阳', '峰折川断', '潮鸣之声', '迅霆断岳', '雷殛', '无瑕重刃'];
    const suddenRingWeapons5 = ['云啸风吟', '不熄的炎光', '霜雪万年', '无光低语', '古木之谕', '辉光裂痕', '潮汐圣典', '凌空'];
    const allEarrings4 = ['截岳力', '望月之芳', '激流', '断空印记', '朝雾蒸'];
    const allRings4 = ['青流华', '断河劲', '鸣霆余烬', '云霞涌', '汹潮'];
    const suddenEarringWeapons4 = ['裂空之击', '逐风惊岚', '承启黎明'];
    const suddenRingWeapons4 = ['燃铁之响', '深庭箴言', '洪流之怒'];

    const seDrops = {};
    allEarrings5.forEach((id) => {
      seDrops[id] = { weight5: 0.80 / 30, rarity: 5, category: 'earring', poolSize: 30 };
    });
    suddenEarringWeapons5.forEach((id) => {
      seDrops[id] = { weight5: 0.20 / 8, rarity: 5, category: 'weapon', poolSize: 8 };
    });
    allEarrings4.forEach((id) => {
      seDrops[id] = { weight4: 0.80 / 5, rarity: 4, category: 'earring' };
    });
    suddenEarringWeapons4.forEach((id) => {
      seDrops[id] = { weight4: 0.20 / 3, rarity: 4, category: 'weapon' };
    });

    list.push({
      id: 'sc_earring',
      pairId: null,
      type: 'sudden',
      typeLabel: '突发危机讨伐',
      costLabel: '异辉晶钥石 ×1',
      costType: 'radiant_key',
      costAmount: 1,
      name: '拿它们热身（耳环专池）',
      lv70Name: '其实是我先惹的（耳环专池）',
      subName: '弗利斯 · 首领：铁鬃霸主 · 全 30 件金色耳环 + 8 把金色武器',
      boss: '铁鬃霸主',
      pairedDungeonId: null,
      pairedName: null,
      lv80Label: '拿它们热身 · 难度6 (Lv.80)',
      lv70Label: '其实是我先惹的 · 难度5 (Lv.70)',
      earringPoolSize: 30,
      ringPoolSize: 0,
      drops: seDrops
    });

    // 4. 突发危机讨伐 · 戒指专池（森彩灵蝶，异辉晶钥石 ×1）
    const srDrops = {};
    allRings5.forEach((id) => {
      srDrops[id] = { weight5: 0.80 / 30, rarity: 5, category: 'ring', poolSize: 30 };
    });
    suddenRingWeapons5.forEach((id) => {
      srDrops[id] = { weight5: 0.20 / 8, rarity: 5, category: 'weapon', poolSize: 8 };
    });
    allRings4.forEach((id) => {
      srDrops[id] = { weight4: 0.80 / 5, rarity: 4, category: 'ring' };
    });
    suddenRingWeapons4.forEach((id) => {
      srDrops[id] = { weight4: 0.20 / 3, rarity: 4, category: 'weapon' };
    });

    list.push({
      id: 'sc_ring',
      pairId: null,
      type: 'sudden',
      typeLabel: '突发危机讨伐',
      costLabel: '异辉晶钥石 ×1',
      costType: 'radiant_key',
      costAmount: 1,
      name: '已确认目标（戒指专池）',
      lv70Name: '锤子啊！！！（戒指专池）',
      subName: '其他地区 · 首领：森彩灵蝶 · 全 30 件金色戒指 + 8 把金色武器',
      boss: '森彩灵蝶',
      pairedDungeonId: null,
      pairedName: null,
      lv80Label: '已确认目标 · 难度6 (Lv.80)',
      lv70Label: '锤子啊！！！ · 难度5 (Lv.70)',
      earringPoolSize: 0,
      ringPoolSize: 30,
      drops: srDrops
    });

    return list;
  }

  // 全 23 名公测已实装角色（含官方 Lv.45 5★ 推荐、公测 1.0 攻略推荐、4★ 中期过渡）
  const CHARACTERS = [
    {
      id: 'tushan_xiaoyu',
      name: '涂山小玉',
      avatar: './assets/avatars/tushan_xiaoyu.webp',
      rarity: 5,
      elements: ['风', '光'],
      role: '猛攻',
      release: '2026-11-26 · v1.0 限定',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '长空协奏 4件套',
          slots: { weapon: '云啸风吟', top: '星云同声', bottom: '心之回响', earring: '翠华响', ring: '琉璃卷云' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（长空协奏）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '长空协奏 4件套（风光超限核心）',
          slots: { weapon: '云啸风吟', top: '星云同声', bottom: '心之回响', earring: '翠华响', ring: '琉璃卷云' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 长空协奏',
          slots: { weapon: '逐风惊岚', top: '流光之音', bottom: '流光和鸣', earring: '望月之芳', ring: '青流华' }
        }
      ]
    },
    {
      id: 'yuan_qiandai',
      name: '源千代',
      avatar: './assets/avatars/yuan_qiandai.png',
      rarity: 5,
      elements: ['暗'],
      role: '爆发',
      release: '2026-12-17 · v1.0 限定',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '藏锋破势 4件套',
          slots: { weapon: '暗华缭乱', top: '勇者的锐意', bottom: '勇者的篇章', earring: '彼岸之影', ring: '散月之华' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '官方系统 Lv.30',
          setNote: '紫色 长空协奏',
          slots: { weapon: '逐风惊岚', top: '流光之音', bottom: '流光和鸣', earring: '望月之芳', ring: '青流华' }
        }
      ]
    },
    {
      id: 'xiaer',
      name: '夏儿',
      avatar: './assets/avatars/xiaer.webp',
      rarity: 5,
      elements: ['水', '光'],
      role: '爆发',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '藏锋破势 4件套',
          slots: { weapon: '破晓之光', top: '勇者的锐意', bottom: '勇者的篇章', earring: '曙光坠临', ring: '晨星将升' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（藏锋破势）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '藏锋破势 4件套（光系直伤核爆）',
          slots: { weapon: '破晓之光', top: '勇者的锐意', bottom: '勇者的篇章', earring: '曙光坠临', ring: '晨星将升' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 昂扬巡礼',
          slots: { weapon: '洪流之怒', top: '出征者的决意', bottom: '出征者的战歌', earring: '截岳力', ring: '断河劲' }
        }
      ]
    },
    {
      id: 'hongbaoshi',
      name: '红宝石',
      avatar: './assets/avatars/hongbaoshi.webp',
      rarity: 5,
      elements: ['火', '雷'],
      role: '猛攻',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '藏锋破势 4件套',
          slots: { weapon: '旷野烈阳', top: '勇者的锐意', bottom: '勇者的篇章', earring: '耀阳的征途', ring: '灼热的长路' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（藏锋破势）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '藏锋破势 4件套',
          slots: { weapon: '旷野烈阳', top: '勇者的锐意', bottom: '勇者的篇章', earring: '耀阳的征途', ring: '灼热的长路' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 昂扬巡礼',
          slots: { weapon: '燃铁之响', top: '出征者的决意', bottom: '出征者的战歌', earring: '截岳力', ring: '断河劲' }
        }
      ]
    },
    {
      id: 'moyin',
      name: '末音',
      avatar: './assets/avatars/moyin.webp',
      rarity: 5,
      elements: ['雷', '风'],
      role: '猛攻',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '星月齐音 4件套',
          slots: { weapon: '雷殛', top: '巡星之风', bottom: '齐律之履', earring: '逐霆猎响', ring: '雷羽疾歌' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（星月齐音 2+1+1）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '星月齐音 2件 + 行旅下 + 摧锋雷戒',
          slots: { weapon: '雷殛', top: '巡星之风', bottom: '战意征痕', earring: '逐霆猎响', ring: '惊霆的判罚' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 长空协奏',
          slots: { weapon: '裂空之击', top: '流光之音', bottom: '流光和鸣', earring: '望月之芳', ring: '青流华' }
        }
      ]
    },
    {
      id: 'peipei',
      name: '佩佩',
      avatar: './assets/avatars/peipei.webp',
      rarity: 5,
      elements: ['地', '光'],
      role: '爆发',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '昂扬巡礼 4件套',
          slots: { weapon: '峰折川断', top: '扬戈之意', bottom: '凯行之声', earring: '石心', ring: '山骨' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（昂扬巡礼）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '昂扬巡礼 4件套',
          slots: { weapon: '峰折川断', top: '扬戈之意', bottom: '凯行之声', earring: '石心', ring: '山骨' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 昂扬巡礼',
          slots: { weapon: '承启黎明', top: '出征者的决意', bottom: '出征者的战歌', earring: '截岳力', ring: '断河劲' }
        }
      ]
    },
    {
      id: 'lanxiangzi',
      name: '兰香子',
      avatar: './assets/avatars/lanxiangzi.webp',
      rarity: 5,
      elements: ['冰', '暗'],
      role: '增幅',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '霜雪万年', top: '归律之诗', bottom: '归律之音', earring: '陨霜之花', ring: '碎雪之晶' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 超限队（陷阵勇志）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '充能武器 + 陷阵勇志 4件套',
          slots: { weapon: '辉光裂痕', top: '归律之诗', bottom: '归律之音', earring: '陨霜之花', ring: '碎雪之晶' }
        },
        {
          id: 'guide_2',
          label: '社区攻略 · 直伤队（行旅磨锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '充能武器 + 行旅磨锋 4件（混搭紫装激流）',
          slots: { weapon: '辉光裂痕', top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '磐途遗痕' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 昂扬巡礼',
          slots: { weapon: '承启黎明', top: '出征者的决意', bottom: '出征者的战歌', earring: '截岳力', ring: '断河劲' }
        }
      ]
    },
    {
      id: 'misha',
      name: '米砂',
      avatar: './assets/avatars/misha.webp',
      rarity: 5,
      elements: ['木', '风'],
      role: '赋予',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '愈伤的慈悲 4件套',
          slots: { weapon: '古木之谕', top: '树海之荫', bottom: '朝露之嬉', earring: '树海同契', ring: '青藤礼赞' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（复奏之章）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '复奏之章 4件套（全队回能加速）',
          slots: { weapon: '古木之谕', top: '星息流转', bottom: '星息之光', earring: '翠之息', ring: '青之生' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 行旅磨锋',
          slots: { weapon: '深庭箴言', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '汹潮' }
        }
      ]
    },
    {
      id: 'luluka',
      name: '璐璐卡',
      avatar: './assets/avatars/luluka.webp',
      rarity: 5,
      elements: ['水', '冰'],
      role: '赋予',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '愈伤的慈悲 4件套',
          slots: { weapon: '潮汐圣典', top: '树海之荫', bottom: '朝露之嬉', earring: '涌泉之礼', ring: '涟漪不息' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 双充能（行旅磨锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '行旅磨锋 4件（混搭紫装激流）',
          slots: { weapon: '潮汐圣典', top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '巨浪击天' }
        },
        {
          id: 'guide_2',
          label: '社区攻略 · 群怪过渡（紫装摧锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '紫色 摧锋 4件套',
          slots: { weapon: '潮汐圣典', top: '破晓序曲', bottom: '夜幕终曲', earring: '断空印记', ring: '鸣霆余烬' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 行旅磨锋',
          slots: { weapon: '洪流之怒', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '汹潮' }
        }
      ]
    },
    {
      id: 'abi',
      name: '阿比',
      avatar: './assets/avatars/abi.webp',
      rarity: 5,
      elements: ['水', '木'],
      role: '破坏',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '隙间锐影 4件套',
          slots: { weapon: '潮鸣之声', top: '青霄决意', bottom: '青霄奏鸣', earring: '深葬之渊', ring: '沉溺之崖' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 性价比（紫装摧锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '潮汐圣典 + 紫色 摧锋 4件套',
          slots: { weapon: '潮汐圣典', top: '破晓序曲', bottom: '夜幕终曲', earring: '断空印记', ring: '鸣霆余烬' }
        },
        {
          id: 'guide_2',
          label: '社区攻略 · 双充能（行旅磨锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '潮汐圣典 + 行旅磨锋 4件（紫金混搭）',
          slots: { weapon: '潮汐圣典', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '巨浪击天' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 摧锋',
          slots: { weapon: '洪流之怒', top: '破晓序曲', bottom: '夜幕终曲', earring: '断空印记', ring: '鸣霆余烬' }
        }
      ]
    },
    {
      id: 'falanta',
      name: '法兰塔',
      avatar: './assets/avatars/falanta.webp',
      rarity: 5,
      elements: ['风', '雷'],
      role: '破坏',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '摧锋 4件套',
          slots: { weapon: '云啸风吟', top: '破阻长歌', bottom: '破风之锋', earring: '乘风巡空', ring: '乘风长行' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（摧锋混搭）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '摧锋 4件（紫装鸣霆余烬省资源）',
          slots: { weapon: '云啸风吟', top: '破阻长歌', bottom: '破风之锋', earring: '乘风巡空', ring: '鸣霆余烬' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 摧锋',
          slots: { weapon: '燃铁之响', top: '破晓序曲', bottom: '夜幕终曲', earring: '断空印记', ring: '鸣霆余烬' }
        }
      ]
    },
    {
      id: 'jisebeilu',
      name: '姬瑟贝露',
      avatar: './assets/avatars/jisebeilu.webp',
      rarity: 5,
      elements: ['雷', '暗'],
      role: '破坏',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '摧锋 4件套',
          slots: { weapon: '迅霆断岳', top: '破阻长歌', bottom: '破风之锋', earring: '落雷的裁决', ring: '惊霆的判罚' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 短线（摧锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '摧锋 4件（紫装鸣霆余烬）',
          slots: { weapon: '迅霆断岳', top: '破阻长歌', bottom: '破风之锋', earring: '落雷的裁决', ring: '鸣霆余烬' }
        },
        {
          id: 'guide_2',
          label: '社区攻略 · 长线（复奏2+散件）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '复奏 2件 + 摧锋耳 + 陷阵雷戒',
          slots: { weapon: '迅霆断岳', top: '星息流转', bottom: '星息之光', earring: '落雷的裁决', ring: '碎星' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 摧锋',
          slots: { weapon: '裂空之击', top: '破晓序曲', bottom: '夜幕终曲', earring: '断空印记', ring: '鸣霆余烬' }
        }
      ]
    },

    // ================= 4★ 角色（11 名） =================
    {
      id: 'telala',
      name: '忒拉拉',
      avatar: './assets/avatars/telala.webp',
      rarity: 4,
      elements: ['火', '风'],
      role: '猛攻',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '长空协奏 4件套',
          slots: { weapon: '不熄的炎光', top: '星云同声', bottom: '心之回响', earring: '赤焰融星', ring: '火华之绽' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（长空协奏）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '长空协奏 4件套',
          slots: { weapon: '不熄的炎光', top: '星云同声', bottom: '心之回响', earring: '赤焰融星', ring: '火华之绽' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 长空协奏',
          slots: { weapon: '燃铁之响', top: '流光之音', bottom: '流光和鸣', earring: '望月之芳', ring: '青流华' }
        }
      ]
    },
    {
      id: 'xifuliya',
      name: '西芙莉雅',
      avatar: './assets/avatars/xifuliya.webp',
      rarity: 4,
      elements: ['风', '木'],
      role: '猛攻',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '星月齐音 4件套',
          slots: { weapon: '云啸风吟', top: '巡星之风', bottom: '齐律之履', earring: '静聆森音', ring: '绿野风吟' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（长空协奏）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '长空协奏 4件套',
          slots: { weapon: '云啸风吟', top: '星云同声', bottom: '心之回响', earring: '翠华响', ring: '琉璃卷云' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 长空协奏',
          slots: { weapon: '燃铁之响', top: '流光之音', bottom: '流光和鸣', earring: '望月之芳', ring: '青流华' }
        }
      ]
    },
    {
      id: 'hanyouyou',
      name: '寒悠悠',
      avatar: './assets/avatars/hanyouyou.webp',
      rarity: 4,
      elements: ['火', '木'],
      role: '增幅',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '旷野烈阳', top: '归律之诗', bottom: '归律之音', earring: '灼长空', ring: '炽天穹' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（双充能·陷阵）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '不熄的炎光 + 陷阵勇志 4件套',
          slots: { weapon: '不熄的炎光', top: '归律之诗', bottom: '归律之音', earring: '灼长空', ring: '炽天穹' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 陷阵勇志',
          slots: { weapon: '燃铁之响', top: '先驱之旗', bottom: '决战之心', earring: '朝雾蒸', ring: '云霞涌' }
        }
      ]
    },
    {
      id: 'pengpeng',
      name: '芃芃',
      avatar: './assets/avatars/pengpeng.webp',
      rarity: 4,
      elements: ['火', '地'],
      role: '增幅',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '不熄的炎光', top: '归律之诗', bottom: '归律之音', earring: '灼长空', ring: '炽天穹' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 直伤重击队（行旅磨锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '行旅磨锋 4件（紫金混搭）',
          slots: { weapon: '不熄的炎光', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '巨浪击天' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 陷阵勇志',
          slots: { weapon: '燃铁之响', top: '先驱之旗', bottom: '决战之心', earring: '朝雾蒸', ring: '云霞涌' }
        }
      ]
    },
    {
      id: 'lili',
      name: '莉莉',
      avatar: './assets/avatars/lili.webp',
      rarity: 4,
      elements: ['风'],
      role: '增幅',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '云啸风吟', top: '归律之诗', bottom: '归律之音', earring: '森与风的盟约', ring: '林间祈语' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 长循环（陷阵勇志）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '云啸风吟', top: '归律之诗', bottom: '归律之音', earring: '森与风的盟约', ring: '林间祈语' }
        },
        {
          id: 'guide_2',
          label: '社区攻略 · 短线（行旅磨锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '行旅磨锋 4件（混搭紫装激流）',
          slots: { weapon: '云啸风吟', top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '巨浪击天' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 行旅磨锋',
          slots: { weapon: '逐风惊岚', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '汹潮' }
        }
      ]
    },
    {
      id: 'midi',
      name: '米蒂',
      avatar: './assets/avatars/midi.webp',
      rarity: 4,
      elements: ['雷'],
      role: '增幅',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '迅霆断岳', top: '归律之诗', bottom: '归律之音', earring: '裂隙', ring: '碎星' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（长循环·陷阵）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '迅霆断岳', top: '归律之诗', bottom: '归律之音', earring: '裂隙', ring: '碎星' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 陷阵勇志',
          slots: { weapon: '裂空之击', top: '先驱之旗', bottom: '决战之心', earring: '朝雾蒸', ring: '云霞涌' }
        }
      ]
    },
    {
      id: 'fengtang',
      name: '枫糖',
      avatar: './assets/avatars/fengtang.webp',
      rarity: 4,
      elements: ['光', '木'],
      role: '增幅',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '辉光裂痕', top: '归律之诗', bottom: '归律之音', earring: '光之颂歌', ring: '光之祷告' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 金装（陷阵勇志）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '陷阵勇志 4件套（风光超限辅）',
          slots: { weapon: '辉光裂痕', top: '归律之诗', bottom: '归律之音', earring: '光之颂歌', ring: '光之祷告' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 陷阵勇志',
          slots: { weapon: '承启黎明', top: '先驱之旗', bottom: '决战之心', earring: '朝雾蒸', ring: '云霞涌' }
        }
      ]
    },
    {
      id: 'xinglinzhe',
      name: '星临者（主角）',
      avatar: './assets/avatars/xinglinzhe.webp',
      rarity: 4,
      elements: ['无'],
      role: '增幅',
      release: '2026-11-26 · v1.0 主角',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '陷阵勇志 4件套',
          slots: { weapon: '无瑕重刃', top: '归律之诗', bottom: '归律之音', earring: '锐利之心', ring: '英勇守望' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 超限队（陷阵勇志）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '无瑕重刃 + 陷阵勇志 4件套',
          slots: { weapon: '无瑕重刃', top: '归律之诗', bottom: '归律之音', earring: '锐利之心', ring: '英勇守望' }
        },
        {
          id: 'guide_2',
          label: '社区攻略 · 直伤队（行旅磨锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '无瑕重刃 + 行旅磨锋 4件（混搭紫装激流）',
          slots: { weapon: '无瑕重刃', top: '战风盈身', bottom: '战意征痕', earring: '激流', ring: '巨浪击天' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 行旅磨锋',
          slots: { weapon: '逐风惊岚', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '汹潮' }
        }
      ]
    },
    {
      id: 'katalu',
      name: '卡塔露',
      avatar: './assets/avatars/katalu.webp',
      rarity: 4,
      elements: ['地', '火'],
      role: '赋予',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '行旅磨锋 4件套',
          slots: { weapon: '峰折川断', top: '战风盈身', bottom: '战意征痕', earring: '负岳之印', ring: '磐途遗痕' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 六弦防御向（行旅磨锋）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '潮汐圣典 + 行旅磨锋 4件套',
          slots: { weapon: '潮汐圣典', top: '战风盈身', bottom: '战意征痕', earring: '负岳之印', ring: '磐途遗痕' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 行旅磨锋',
          slots: { weapon: '燃铁之响', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '汹潮' }
        }
      ]
    },
    {
      id: 'ainisi',
      name: '艾妮丝',
      avatar: './assets/avatars/ainisi.webp',
      rarity: 4,
      elements: ['光', '地'],
      role: '赋予',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '愈伤的慈悲 4件套',
          slots: { weapon: '辉光裂痕', top: '树海之荫', bottom: '朝露之嬉', earring: '圣辉回响', ring: '圣辉恩祝' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 六弦（复奏之章）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '复奏之章 4件套',
          slots: { weapon: '辉光裂痕', top: '星息流转', bottom: '星息之光', earring: '日月轮转', ring: '星河回澜' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 行旅磨锋',
          slots: { weapon: '承启黎明', top: '未竟的征途', bottom: '未尽的荒路', earring: '激流', ring: '汹潮' }
        }
      ]
    },
    {
      id: 'nuonuo',
      name: '诺诺',
      avatar: './assets/avatars/nuonuo.webp',
      rarity: 4,
      elements: ['地'],
      role: '破坏',
      release: '2026-11-26 · v1.0 常驻',
      builds: [
        {
          id: 'official',
          label: '官方推荐（金色）',
          source: '官方系统 Lv.45',
          setNote: '隙间锐影 4件套',
          slots: { weapon: '峰折川断', top: '青霄决意', bottom: '青霄奏鸣', earring: '幽月印', ring: '寒日照' }
        },
        {
          id: 'guide_1',
          label: '社区攻略 · 佩佩队（复奏2+隙间2）',
          source: '社区 · 臧贺Lunmta 公测 1.0',
          setNote: '迅霆断岳 + 复奏2件 + 隙间2件',
          slots: { weapon: '迅霆断岳', top: '星息流转', bottom: '星息之光', earring: '幽月印', ring: '寒日照' }
        },
        {
          id: 'mid4',
          label: '中期过渡（紫色）',
          source: '紫装过渡',
          setNote: '紫色 昂扬巡礼',
          slots: { weapon: '承启黎明', top: '出征者的决意', bottom: '出征者的战歌', earring: '截岳力', ring: '断河劲' }
        }
      ]
    }
  ];

  const DUNGEONS = buildDungeons();

  // 索引 Map 方便 O(1) 查询
  const SET_MAP = Object.fromEntries(SETS.map((s) => [s.id, s]));
  const EQUIP_MAP = Object.fromEntries(EQUIPMENTS.map((e) => [e.id, e]));
  const DUNGEON_MAP = Object.fromEntries(DUNGEONS.map((d) => [d.id, d]));
  const CHAR_MAP = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

  // 预计算：每件装备被哪些角色推荐（区分官方推荐 & 攻略推荐 & 4★过渡）
  const EQUIP_USAGE = {};
  EQUIPMENTS.forEach((e) => {
    EQUIP_USAGE[e.id] = { official: [], guide: [], mid4: [], allChars: [] };
  });

  CHARACTERS.forEach((ch) => {
    const seen = new Set();
    ch.builds.forEach((b) => {
      Object.entries(b.slots).forEach(([slot, eqId]) => {
        if (!eqId || !EQUIP_USAGE[eqId]) return;
        const entry = { charId: ch.id, charName: ch.name, rarity: ch.rarity, buildLabel: b.label, buildId: b.id, slot };
        if (b.id === 'official') {
          EQUIP_USAGE[eqId].official.push(entry);
        } else if (b.id === 'mid4') {
          EQUIP_USAGE[eqId].mid4.push(entry);
        } else {
          if (!EQUIP_USAGE[eqId].guide.some((x) => x.charId === ch.id && x.buildId === b.id)) {
            EQUIP_USAGE[eqId].guide.push(entry);
          }
        }
        if (!seen.has(eqId)) {
          seen.add(eqId);
          EQUIP_USAGE[eqId].allChars.push(ch.id);
        }
      });
    });
  });

  return {
    META,
    SLOTS,
    SLOT_ORDER,
    ELEMENTS,
    ROLES,
    STAR_UP_COSTS,
    FORGE_RATES,
    SETS,
    SET_MAP,
    EQUIPMENTS,
    EQUIP_MAP,
    BASE_PAIRS,
    DUNGEONS,
    DUNGEON_MAP,
    CHARACTERS,
    CHAR_MAP,
    EQUIP_USAGE
  };
})();
