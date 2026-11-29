// 无 BWIKI 分类可采集的图鉴：先提供示例条目，公测后按 M5 流程替换。
const NOTICE = '';

export const enemyCatalog = {
  notice: '敌人图鉴：共 18 条整理条目，持续更新。',
  items: [
    {
      id: 'enemy-xunlang',
      name: '迅狼',
      category: '普通',
      rarity: '一星',
      tags: ['风', '兽形'],
      summary: '风元素普通敌人，行动速度快，常以小群出现。',
      desc: '风元素普通敌人，擅长突进撕咬，破韧后可打出硬直。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '风' }
      ],
      sections: [{ title: '应对建议', text: '闪避第一次突进后从侧后方输出，优先打断蓄力扑击。' }],
      verified: false
    },
    {
      id: 'enemy-caiji',
      name: '菜鸡',
      category: '普通',
      rarity: '一星',
      tags: ['木', '禽形'],
      summary: '木元素普通敌人，攻击欲望低，适合作为采集路上的练手目标。',
      desc: '木元素普通敌人，会短距离冲刺啄击，威胁较低。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '木' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'enemy-bingsulang',
      name: '冰速狼',
      category: '普通',
      rarity: '二星',
      tags: ['冰', '兽形'],
      summary: '冰元素普通敌人，移动时留下短暂减速地带。',
      desc: '冰元素普通敌人，擅长绕后与减速，成群时压迫感明显。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '冰' }
      ],
      sections: [{ title: '应对建议', text: '避免在减速地带内站桩，利用火元素快速清场。' }],
      verified: false
    },
    {
      id: 'enemy-shuangrenlang',
      name: '霜刃狼',
      category: '精英',
      rarity: '三星',
      tags: ['冰', '兽形', '精英'],
      summary: '冰元素精英敌人，扑击附带霜刃范围伤害。',
      desc: '冰元素精英敌人，拥有两段扑击与范围霜刃，破韧窗口较短。',
      fields: [
        { label: '类型', value: '精英' },
        { label: '元素', value: '冰' }
      ],
      sections: [{ title: '应对建议', text: '保留闪避应对第二段扑击，破韧后集中爆发。' }],
      verified: false
    },
    {
      id: 'enemy-shuilingzai',
      name: '水灵仔',
      category: '普通',
      rarity: '一星',
      tags: ['水', '灵体'],
      summary: '水元素普通敌人，远程水弹攻击。',
      desc: '水元素普通敌人，保持距离发射水弹，近身后会快速后撤。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '水' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'enemy-shuilingou',
      name: '水灵偶',
      category: '普通',
      rarity: '二星',
      tags: ['水', '灵体'],
      summary: '水灵仔的强化形态，水弹会分裂。',
      desc: '水元素普通敌人，水弹命中后分裂为小水珠，注意走位。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '水' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'enemy-xilingou',
      name: '汐灵偶',
      category: '普通',
      rarity: '二星',
      tags: ['水', '灵体'],
      summary: '潮汐环境下的水灵偶，攻击附带击退。',
      desc: '水元素普通敌人，涨潮时攻击范围扩大。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '水' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'enemy-huolingzai',
      name: '火灵仔',
      category: '普通',
      rarity: '一星',
      tags: ['火', '灵体'],
      summary: '火元素普通敌人，贴身自爆造成范围伤害。',
      desc: '火元素普通敌人，血量降低后会进入自爆读条。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '火' }
      ],
      sections: [{ title: '应对建议', text: '看到读条立即拉开距离，或用远程攻击提前击破。' }],
      verified: false
    },
    {
      id: 'enemy-huolingou',
      name: '火灵偶',
      category: '普通',
      rarity: '二星',
      tags: ['火', '灵体'],
      summary: '火灵仔的强化形态，会留下灼烧地面。',
      desc: '火元素普通敌人，自爆后残留灼烧区域，限制走位。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '火' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'enemy-yanjialing',
      name: '岩甲蜥',
      category: '精英',
      rarity: '三星',
      tags: ['地', '鳞形', '精英'],
      summary: '地元素精英敌人，正面护甲高，需要绕后破韧。',
      desc: '地元素精英敌人，正面减伤明显，尾部横扫范围大。',
      fields: [
        { label: '类型', value: '精英' },
        { label: '元素', value: '地' }
      ],
      sections: [{ title: '应对建议', text: '优先攻击侧后方，利用冰/木元素打出破韧。' }],
      verified: false
    },
    {
      id: 'enemy-panjia',
      name: '磐甲兽',
      category: '首领',
      rarity: '四星',
      tags: ['地', '兽形', '首领'],
      summary: '地元素首领，拥有冲锋与落石两套范围技。',
      desc: '地元素首领敌人，冲锋后接落石，场地边缘会持续塌陷。',
      fields: [
        { label: '类型', value: '首领' },
        { label: '元素', value: '地' }
      ],
      sections: [{ title: '应对建议', text: '引导冲锋撞墙可创造长硬直，落石阶段优先清理场地中央。' }],
      verified: false
    },
    // ---- 以下条目自 9game 攻略文结构化提取（野生奇波/亚种口径，待公测校对） ----
    {
      id: 'enemy-luanguanlinghu',
      name: '萝冠灵狐',
      category: '普通',
      rarity: '二星',
      tags: ['木', '兽形'],
      summary: '木元素奇波，头顶如戴上萝冠，擅长远程木属性光束压制。',
      desc: '技能「萝冠之息」对附近领域打出约 165.9% 木伤并施加木属印记，可削减敌人木抗约 8 秒；「灵木」连续发射 10 枚灵木弹，每枚约 37.2% 木伤，压制节奏强。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '木' },
        { label: '技能', value: '萝冠之息 / 灵木' }
      ],
      sections: [{ title: '应对建议', text: '光束弹幕密集，建议侧向绕行拉近距离打断，用火/地元素快速破韧。' }],
      source: '9game《全奇波图鉴 | 强力奇波介绍》(www.9game.cn/lsxyly/11826196.html)',
      verified: false
    },
    {
      id: 'enemy-lieyanjiaoniu',
      name: '烈焰角牛',
      category: '精英',
      rarity: '三星',
      tags: ['火', '兽形', '精英'],
      summary: '火元素奇波，蓄力挥拳的多段矩形范围攻击，压迫感强。',
      desc: '技能「烈焰冲拳」蓄力后向前挥拳，对矩形范围打出 6 次火伤并降低敌人火抗；「燎焰之拳」可响应攻击瞬移至目标身旁打出约 138% 火伤，近战威胁高。',
      fields: [
        { label: '类型', value: '精英' },
        { label: '元素', value: '火' },
        { label: '技能', value: '烈焰冲拳 / 燎焰之拳' }
      ],
      sections: [{ title: '应对建议', text: '蓄力挥拳前摇明显，看到抬手立即脱离矩形范围，用冰/水元素克制输出。' }],
      source: '9game《全奇波图鉴 | 强力奇波介绍》(www.9game.cn/lsxyly/11826196.html)',
      verified: false
    },
    {
      id: 'enemy-murongtu',
      name: '目绒兔',
      category: '普通',
      rarity: '一星',
      tags: ['光', '兽形'],
      summary: '光元素奇波，生性胆小，具备为同伴恢复生命的辅助能力。',
      desc: '技能「紧急治疗」为区域内同伴恢复等同自身生命上限约 6.9% 的生命，对低血量（<50%）目标恢复量额外提升 20%，并提升约 8 秒物防和魔防；常与群体野生奇波一同出没。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '光' },
        { label: '技能', value: '紧急治疗' }
      ],
      sections: [{ title: '应对建议', text: '优先集火治疗目标，避免陷入消耗战；单挑时威胁很低。' }],
      source: '9game《全奇波图鉴 | 强力奇波介绍》(www.9game.cn/lsxyly/11826196.html)',
      verified: false
    },
    {
      id: 'enemy-gululu',
      name: '菇噜噜',
      category: '普通',
      rarity: '二星',
      tags: ['暗', '菌形'],
      summary: '暗元素奇波，尾巴形似蘑菇，以毒气类范围攻击骚扰目标。',
      desc: '技能「菇噜噜噜」向周围释放气体，造成约 428.7% 暗伤，降低敌约 10% 移速及 9.9% 物防魔防；「暗魂影」向目标发射影子打出暗伤，持续减益能力突出。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '暗' },
        { label: '技能', value: '菇噜噜噜 / 暗魂影' }
      ],
      sections: [{ title: '应对建议', text: '气体范围攻击附带减速与防御削减，建议远程拉扯规避，或用光元素反制。' }],
      source: '9game《全奇波图鉴 | 强力奇波介绍》(www.9game.cn/lsxyly/11826196.html)',
      verified: false
    },
    {
      id: 'enemy-dulu',
      name: '嘟噜',
      category: '普通',
      rarity: '二星',
      tags: ['地', '兽形'],
      summary: '地元素奇波，张开翅膀高速冲撞，突进路径多段伤害。',
      desc: '技能「一地毛」快速冲撞，路径上共 7 次攻击，每击约 158.8% 地伤并附加地抗下降；「岩石」向前滚动打出约 79.4% 地伤，突进类打法极难近身。',
      fields: [
        { label: '类型', value: '普通' },
        { label: '元素', value: '地' },
        { label: '技能', value: '一地毛 / 岩石' }
      ],
      sections: [{ title: '应对建议', text: '冲撞路径直线易读，提前横向闪避后绕背输出，用冰/水元素克制。' }],
      source: '9game《全奇波图鉴 | 强力奇波介绍》(www.9game.cn/lsxyly/11826196.html)',
      verified: false
    },
    {
      id: 'enemy-helidashi',
      name: '河狸大师',
      category: '精英',
      rarity: '三星',
      tags: ['水', '兽形', '精英'],
      summary: '水元素奇波，连击后接三段重击，附带双防与水抗削减。',
      desc: '技能「大师狸击」连续多次攻击，每次约 118.8% 水伤，随后猛烈攻击打出三次约 299.9% 水伤并降低敌人物防、魔防和水抗；「浪袭」释放贴地波浪打出约 372.1% 水伤，连招总伤害高。',
      fields: [
        { label: '类型', value: '精英' },
        { label: '元素', value: '水' },
        { label: '技能', value: '大师狸击 / 浪袭' }
      ],
      sections: [{ title: '应对建议', text: '连击末段伤害最高，前两段开始侧移拉开距离，贴地波浪需跳避，用地/火元素反制。' }],
      source: '9game《全奇波图鉴 | 强力奇波介绍》(www.9game.cn/lsxyly/11826196.html)',
      verified: false
    },
    {
      id: 'enemy-shuanglingou',
      name: '霜灵偶',
      category: '精英',
      rarity: '三星',
      tags: ['冰', '灵体', '精英'],
      summary: '冰元素灵体，创造冰霜领域的爆发型敌人，与水灵偶同族。',
      desc: '技能「霜寒领域」创造领域，对被命中敌人打出约 1375.9% 冰伤并附加物防、魔防、冰抗下降；「寒冰之罚」召唤 5 枚冰刺攻击目标，每枚约 50% 冰伤。与水灵偶/汐灵偶同属灵体系。',
      fields: [
        { label: '类型', value: '精英' },
        { label: '元素', value: '冰' },
        { label: '技能', value: '霜寒领域 / 寒冰之罚' }
      ],
      sections: [{ title: '应对建议', text: '领域伤害极高且带减益，起手读条时立即撤出范围，用火元素快速破韧。' }],
      source: '9game《全奇波图鉴 | 强力奇波介绍》(www.9game.cn/lsxyly/11826196.html)',
      verified: false
    }
  ]
};

export const dungeonCatalog = {
  notice: '副本图鉴：共 6 个条目，体力与掉落口径参考图鉴截图。',
  items: [
    {
      id: 'dungeon-ligutu',
      name: '离故土',
      category: '委托',
      rarity: 'Lv.10',
      tags: ['委托', '30 体力'],
      summary: '委托副本，消耗 30 体力，产出基础养成素材。',
      desc: '委托类副本，跟随任务指引清理目标区域。',
      fields: [
        { label: '类型', value: '委托' },
        { label: '等级', value: 'Lv.10' },
        { label: '体力', value: '30' }
      ],
      sections: [{ title: '主要掉落', text: '基础素材 ×300、奇波成长道具 ×4。' }],
      verified: false
    },
    {
      id: 'dungeon-jiejing',
      name: '结晶萃取·难度1',
      category: '材料副本',
      rarity: 'Lv.15',
      tags: ['材料副本', '30 体力'],
      summary: '材料副本，产出结晶类突破素材。',
      desc: '材料副本，敌人以元素灵体为主，建议携带克制元素。',
      fields: [
        { label: '类型', value: '材料副本' },
        { label: '等级', value: 'Lv.15' },
        { label: '体力', value: '30' }
      ],
      sections: [{ title: '主要掉落', text: '结晶素材 ×300、元素碎片 ×8。' }],
      verified: false
    },
    {
      id: 'dungeon-qianchui',
      name: '千锤百炼·难度1',
      category: '材料副本',
      rarity: 'Lv.15',
      tags: ['材料副本', '30 体力'],
      summary: '材料副本，产出装备强化素材。',
      desc: '材料副本，敌人护甲较高，建议带破韧能力强的角色。',
      fields: [
        { label: '类型', value: '材料副本' },
        { label: '等级', value: 'Lv.15' },
        { label: '体力', value: '30' }
      ],
      sections: [{ title: '主要掉落', text: '强化矿材 ×300、装备图纸 ×2。' }],
      verified: false
    },
    {
      id: 'dungeon-xunsheng',
      name: '寻生机',
      category: '委托',
      rarity: 'Lv.15',
      tags: ['委托', '30 体力'],
      summary: '委托副本，限时护送目标抵达终点。',
      desc: '委托类副本，护送途中会刷新多波敌人。',
      fields: [
        { label: '类型', value: '委托' },
        { label: '等级', value: 'Lv.15' },
        { label: '体力', value: '30' }
      ],
      sections: [{ title: '主要掉落', text: '角色经验 ×300、委托奖励 ×4。' }],
      verified: false
    },
    {
      id: 'dungeon-taolishan',
      name: '桃李山径',
      category: '材料副本',
      rarity: 'Lv.20',
      tags: ['材料副本', '35 体力'],
      summary: '材料副本，产出料理与药材。',
      desc: '材料副本，敌人以木、水元素为主。',
      fields: [
        { label: '类型', value: '材料副本' },
        { label: '等级', value: 'Lv.20' },
        { label: '体力', value: '35' }
      ],
      sections: [{ title: '主要掉落', text: '食材 ×300、药材 ×8。' }],
      verified: false
    },
    {
      id: 'dungeon-shenyuan',
      name: '深渊回响',
      category: '挑战副本',
      rarity: 'Lv.30',
      tags: ['挑战', '40 体力'],
      summary: '高难挑战副本，按层数结算奖励。',
      desc: '挑战类副本，敌人拥有额外词条，通关层数越高奖励越好。',
      fields: [
        { label: '类型', value: '挑战副本' },
        { label: '等级', value: 'Lv.30' },
        { label: '体力', value: '40' }
      ],
      sections: [{ title: '主要掉落', text: '星结卡、稀有装备图纸。' }],
      verified: false
    }
  ]
};

// 地区阵营：文案采自 BWIKI《普罗米利亚》世界观页（wiki.biligame.com/ap/普罗米利亚，2026-11-24 核对）。
// 图标为该页引用的游戏内阵营徽记（模块:Icon/groups）与官网地区介绍图的 patchwiki 缩略直链，
// 已随 scripts/collect-region-icons.py 落盘待传云目录（微信端经 cloudDetailAsset 映射 images/detail-assets/资料图/）。
// BWIKI 无图的条目（家园海岛/艾登兰/天穹洛特兰/语音提及地区）不配 icon：列表页对缺图直接隐藏图片区。
const REGION_ICON = (path) => 'https://patchwiki.biligame.com/images/ap/' + path;

export const regionCatalog = {
  notice: '地区阵营：已收录 24 处（新芽山谷/辰王朝等），持续补全。',
  items: [
    {
      id: 'region-promelia',
      name: '普罗米利亚大陆',
      category: '大陆',
      rarity: '',
      tags: ['游戏主舞台', '星脉'],
      icon: REGION_ICON('thumb/7/7e/5ow18x2x6shx93t95amjvnhvtab0sne.png/600px-%E5%AE%98%E7%BD%91%E4%B8%96%E7%95%8C%E5%9C%B0%E5%9B%BE.png'),
      summary: '旅谣的主舞台，官网世界地图已公布新芽山谷、夏露露村、弗利斯、镜花洲、勒布。',
      desc: '文明、魔法与幻想生物被星空珍存的传说构筑的广袤星原，大陆之下流淌着孕育生命的星脉。官网世界地图已公布部分地区：新芽山谷、夏露露村、弗利斯、镜花洲、勒布。',
      fields: [
        { label: '类型', value: '大陆' },
        { label: '已公布地区', value: '新芽山谷、夏露露村、弗利斯、镜花洲、勒布' }
      ],
      sections: [
        { title: '世界设定', text: '「那些」战争结束以后，星空仍未回归宁静：凶兽肆虐、引力消散。卡拉玛（象征生命能量）与苏亚（代表停滞虚无）是构成世界循环的两种能量。' }
      ],
      verified: true
    },
    {
      id: 'region-xysg',
      name: '新芽山谷',
      category: '地图区域',
      rarity: '',
      tags: ['已实装地图', '初始区域'],
      icon: REGION_ICON('thumb/6/6c/0x4wcgylf9yhdriw7pg10za62t6v4dy.png/469px-%E6%96%B0%E8%8A%BD%E5%B1%B1%E8%B0%B7%E4%BB%8B%E7%BB%8D.png'),
      summary: 'Sprout Valley · 由森林、山谷、湖泊、草原构成的广大区域，旅人当前的冒险起点。',
      desc: '由森林、山谷、湖泊、草原等构成的广大区域，旅人当前实装大地图所在的冒险起点。西南侧坐落兽人族的夏露露村，更早的居民翼人族聚居断风磐。',
      fields: [
        { label: '英文名', value: 'Sprout Valley' },
        { label: '类型', value: '大区域' },
        { label: '现状', value: '已实装地图' }
      ],
      sections: [
        { title: '主要区域', text: '倚风林地、狼嚎平原、缘岩山地、沐风小径、谷地深涧、迹影崖谷、唤雷遗迹等（据 BWIKI 地图点位数据）。' },
        { title: '聚落', text: '夏露露村（兽人族）、断风磐（翼人族）' }
      ],
      verified: true
    },
    {
      id: 'region-fls',
      name: '弗利斯',
      category: '地图区域',
      rarity: '',
      tags: ['已实装地图', '中世纪风情'],
      icon: REGION_ICON('thumb/c/cb/5zveutju2a2cm5oyjl37bm3i2kfexuq.png/518px-Feilisi.f9679f5c.png'),
      summary: 'Fleece · 以中世纪欧洲为原型的地区，内有自由贸易城邦弗利斯城邦。',
      desc: '以中世纪欧洲为原型的地区，内有文化多元的自由贸易城邦弗利斯城邦（Fleece City），附近遗留有部分第三纪元时期留下的圆环状残骸。',
      fields: [
        { label: '英文名', value: 'Fleece' },
        { label: '类型', value: '大区域' },
        { label: '现状', value: '已实装地图' }
      ],
      sections: [
        { title: '主要区域', text: '弗利斯城、融冬湖、迷迹森林、丰饶谷地、花林幽境、终战之痕等（据 BWIKI 地图点位数据）。' },
        { title: '城市设施', text: '弗利斯特色餐厅「软壳餐厅」、拍卖行「丰获之厅」、热气球形式的广场集市摊铺。' }
      ],
      verified: true
    },
    {
      id: 'region-charlulu',
      name: '夏露露村',
      category: '地图区域',
      rarity: '',
      tags: ['兽人族', '狩猎采集', '已实装地图'],
      icon: REGION_ICON('thumb/1/1c/nzukhoz75gnz291lzwy05ztzywzdb3q.png/150px-Tex_icon_group_large_08.png'),
      summary: 'Charlulu Village · 位于新芽山谷西南的兽人村落，居民以打猎和采集为生。',
      desc: '位于新芽山谷西南侧的兽人村落，居民们以打猎和采集为生，与外界的交流沟通很少。既是阵营也是已实装的村落地图。',
      fields: [
        { label: '英文名', value: 'Charlulu Village' },
        { label: '类型', value: '村落 · 阵营' },
        { label: '所属', value: '新芽山谷' }
      ],
      sections: [
        { title: '村落概况', text: '坐落于森林边缘，是家园系统与奇波栖息的重要区域；村落设有集市，并围绕狩猎采集展开日常。' }
      ],
      verified: true
    },
    {
      id: 'region-jiayuan',
      name: '家园海岛',
      category: '地图区域',
      rarity: '',
      tags: ['家园系统', '建造派驻'],
      summary: '旅人的家园海岛，可自由建造、种植与派驻奇波生产资源。',
      desc: '家园系统的舞台：自由建造与装修、种植食材、派驻奇波与角色生产资源。',
      fields: [
        { label: '类型', value: '地图区域' },
        { label: '玩法', value: '家园建造 · 派驻' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'region-jinghuazhou',
      name: '镜花洲',
      category: '地区',
      rarity: '',
      tags: ['江南水乡', '辰王朝'],
      icon: REGION_ICON('thumb/9/9a/f274kxvqsa3sa8xmnm249yuh5ufrvqw.png/468px-%E9%95%9C%E8%8A%B1%E6%B4%B2%E4%BB%8B%E7%BB%8D.png'),
      summary: 'Jinghua Cape · 以中国江南水乡为原型的地区，所属国度辰王朝。',
      desc: '以中国江南水乡为原型的地区，所属国度辰王朝（Chen Dynasty）。',
      fields: [
        { label: '英文名', value: 'Jinghua Cape' },
        { label: '类型', value: '地区' },
        { label: '所属', value: '辰王朝' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-lebu',
      name: '勒布',
      category: '地区',
      rarity: '',
      tags: ['蒸汽工业', '罗吉尼亚联邦'],
      icon: REGION_ICON('thumb/8/8f/2rcwk1s6xk53ley1sml75xunfkboar0.png/518px-Lebe.1093428a.png'),
      summary: 'Lebe · 以蒸汽工业文明为原型的地区，所属国度罗吉尼亚联邦。',
      desc: '以蒸汽工业文明为原型的地区，所属国度罗吉尼亚联邦（Rogenia Union），擅长魔导技术与飞空艇技术。',
      fields: [
        { label: '英文名', value: 'Lebe' },
        { label: '类型', value: '地区' },
        { label: '所属', value: '罗吉尼亚联邦' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-qinghuaxiang',
      name: '青华乡',
      category: '地区',
      rarity: '',
      tags: ['涂山氏', '狐人族'],
      icon: REGION_ICON('thumb/3/35/lo8oy77xhlcjl9eg1tveun5l0bh5rxb.png/150px-Tex_icon_group_large_18.png'),
      summary: 'Qinghua Village · 涂山小玉等涂山氏的故乡，入口与水月居中的镜子相连。',
      desc: '涂山小玉等涂山氏的故乡，入口和水月居中的镜子相连，推测所属辰王朝。',
      fields: [
        { label: '英文名', value: 'Qinghua Village' },
        { label: '类型', value: '地区' },
        { label: '所属', value: '辰王朝（推测）' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-chenwangchao',
      name: '辰王朝',
      category: '阵营',
      rarity: '',
      tags: ['国度', '镜花洲所属'],
      icon: REGION_ICON('thumb/0/05/bttp92slaieu81pd37gf33utjtcrblc.png/150px-Tex_icon_group_large_01.png'),
      summary: 'Chen Dynasty · 镜花洲所属国度，以中国为原型，曾于壬阳关下大破艾登兰南征。',
      desc: '镜花洲所属的国家，以中国为原型。弗利斯有辰王朝的边关壬阳关，从地图可知辰王朝位于弗利斯东南方。龙代之后，辰王朝阻拦了盛极一时的艾登兰的南征，艾登兰之王与辰皇帝于壬阳关下爆发大战，痕迹延续至今，被称为【终战之痕】。',
      fields: [
        { label: '英文名', value: 'Chen Dynasty' },
        { label: '类型', value: '国度' },
        { label: '领地', value: '镜花洲、壬阳关、青华乡（推测）' }
      ],
      sections: [
        { title: '代表角色', text: '涂山芷霜、洛卿、芃芃 等（据 BWIKI 角色阵营属性）。' }
      ],
      verified: true
    },
    {
      id: 'region-luojiya',
      name: '罗吉亚帝国',
      category: '阵营',
      rarity: '',
      tags: ['国度', '至光女神'],
      icon: REGION_ICON('thumb/3/34/o4mxa10mddlvg0ztg54ifz8bihoun79.png/150px-Tex_icon_group_large_02.png'),
      summary: 'Rosier Empire · 智人主导的国度，信仰至光女神，流行光明魔法。',
      desc: '智人主导的国度，信仰至光女神，流行光明魔法，对兽人族有歧视与迫害行为。据姬瑟贝露所说，帝国最早传唱的教义中并没有排斥和敌视兽人的内容。位于夏露露村南方，与阿瓦利安有水路贸易。',
      fields: [
        { label: '英文名', value: 'Rosier Empire' },
        { label: '类型', value: '国度' },
        { label: '领地', value: '布兰泽亚 等' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-luojiniya',
      name: '罗吉尼亚联邦',
      category: '阵营',
      rarity: '',
      tags: ['国度', '魔导飞空艇'],
      icon: REGION_ICON('thumb/9/97/kwpozyfz2e4jfzgsb5th0jfvo0eefys.png/150px-Tex_icon_group_large_03.png'),
      summary: 'Rogenia Union · 勒布所属国度，擅长魔导技术与飞空艇技术。',
      desc: '勒布所属的国家，可能是蒸汽工业文明为主的地区/国度，擅长魔导技术与飞空艇技术。',
      fields: [
        { label: '英文名', value: 'Rogenia Union' },
        { label: '类型', value: '国度' },
        { label: '领地', value: '勒布' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-qiyun',
      name: '祈云',
      category: '阵营',
      rarity: '',
      tags: ['岛国', '环岛列车'],
      icon: REGION_ICON('thumb/7/78/0lo1pel6hbr1o1cmms0b011fifxgcoh.png/150px-Tex_icon_group_large_04.png'),
      summary: '以日本为原型的岛屿国家，有能驶入海底的环岛列车。',
      desc: '以日本为原型的岛屿国家，有能驶入海底的环岛列车。',
      fields: [
        { label: '类型', value: '国度' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-luosilanse',
      name: '洛斯兰瑟',
      category: '阵营',
      rarity: '',
      tags: ['世界之心', '木精灵'],
      icon: REGION_ICON('thumb/5/5a/ltl760vl2m5kb29qgzmlrxshbyivgrs.png/150px-Tex_icon_group_large_06.png'),
      summary: 'Lors Lains · 「世界之心」，位于未知的森林地区，以木精灵族为主体。',
      desc: '「世界之心」，位于未知的森林地区，以木精灵族为主体。此处还栖息着与木精灵关系友好的碧羽灵龙。英文名曾为 Los Lancer；末音提及的黄金海岸位于其沿海。',
      fields: [
        { label: '英文名', value: 'Lors Lains' },
        { label: '类型', value: '阵营 · 势力' },
        { label: '种族', value: '木精灵族' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-duanfengpan',
      name: '断风磐',
      category: '阵营',
      rarity: '',
      tags: ['翼人族', '鹰神信仰'],
      icon: REGION_ICON('thumb/a/a2/ootitaqngbqn02mohdrbor9u50k8bdt.png/150px-Tex_icon_group_large_09.png'),
      summary: 'Windbreak Weir · 以翼人为主体的村落，信仰鹰神，是新芽山谷更早的居民。',
      desc: '以翼人为主体（翼人属于兽人族）的村落，信仰鹰神。翼人是新芽山谷更早的居民，与之后迁徙而来的夏露露村兽人产生过多次领地纠纷，常年交涉后双方划定了领地边界。',
      fields: [
        { label: '英文名', value: 'Windbreak Weir' },
        { label: '类型', value: '村落 · 阵营' },
        { label: '所属', value: '新芽山谷' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-averian',
      name: '阿瓦利安',
      category: '阵营',
      rarity: '',
      tags: ['高等精灵', '万识汇聚之地'],
      icon: REGION_ICON('thumb/6/66/g444yv042athlbc16kbd52pyr5tvu2m.png/150px-Tex_icon_group_large_07.png'),
      summary: 'Averian · 「万识汇聚之地」，以高等精灵族为主体，位于弗利斯西南方。',
      desc: '「万识汇聚之地」，以高等精灵族为主体，认为洛斯兰瑟的木精灵是守旧派。在弗利斯西南方向的迷迹森林中，存在大量高等精灵遗迹，其中有通往阿瓦利安的道路。',
      fields: [
        { label: '英文名', value: 'Averian' },
        { label: '类型', value: '国度' },
        { label: '领地', value: '阿瓦利安大森林' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-flcschengbang',
      name: '弗利斯城邦',
      category: '阵营',
      rarity: '',
      tags: ['自由贸易城邦', '金色麦穗'],
      icon: REGION_ICON('thumb/7/78/gf1jn2gt7ep7sboybipqdhk9ddwgmkq.png/150px-Tex_icon_group_large_10.png'),
      summary: 'Fleece City · 以金色麦穗为象征的自由贸易城邦，曾是三个大国的交界地。',
      desc: '以金色麦穗为象征、以文化多元闻名的城邦。很久以前弗利斯还是名不见经传的荒野之地，在弗利斯先祖与奇波的合作下，通过农业与贸易逐步发展为辰王朝、阿瓦利安、罗吉亚帝国这三国乃至更广阔范围内的交易中心。',
      fields: [
        { label: '英文名', value: 'Fleece City' },
        { label: '类型', value: '城邦 · 阵营' },
        { label: '所属', value: '弗利斯' }
      ],
      sections: [
        { title: '城市设施', text: '软壳餐厅（弗利斯特色餐厅）、丰获之厅（拍卖行）、广场集市摊铺（热气球摊铺）。' }
      ],
      verified: true
    },
    {
      id: 'region-aidenland',
      name: '艾登兰',
      category: '阵营',
      rarity: '',
      tags: ['骑士起源', '大陆北方'],
      summary: '位于大陆北方，是骑士的起源之地，南征曾止于壬阳关。',
      desc: '位于大陆北方，是骑士的起源之地。龙代之后艾登兰南征被辰王朝所阻，艾登兰之王与辰皇帝大战于壬阳关下，其痕迹延续至今，被称为【终战之痕】。',
      fields: [
        { label: '类型', value: '国度' },
        { label: '位置', value: '大陆北方' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-tianqiongluotelan',
      name: '天穹洛特兰',
      category: '阵营',
      rarity: '',
      tags: ['云海国度', '上古大战'],
      summary: '露米提及的云海国度，数千约以前与龙人族爆发大战。',
      desc: '从露米口中得知的云海国度。数千约以前与龙人族爆发大战，导致龙代文明灭亡。',
      fields: [
        { label: '类型', value: '国度（传闻）' }
      ],
      sections: [],
      verified: true
    },
    {
      id: 'region-huangjinhaian',
      name: '黄金海岸',
      category: '传闻地区',
      rarity: '',
      tags: ['语音提及', '洛斯兰瑟'],
      summary: '从末音口中得知的地区，位于洛斯兰瑟的沿海。',
      desc: '从末音口中得知，位于洛斯兰瑟的沿海。',
      fields: [
        { label: '类型', value: '地区（传闻）' },
        { label: '位置', value: '洛斯兰瑟沿海' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'region-taersixisi',
      name: '塔尔西斯',
      category: '传闻地区',
      rarity: '',
      tags: ['语音提及', '红色沙漠'],
      summary: '末音提及的一片红色沙漠地区，所属不明。',
      desc: '从末音口中得知，其为一片红色沙漠地区，所属不明。',
      fields: [
        { label: '类型', value: '地区（传闻）' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'region-wuhuagu',
      name: '雾花谷',
      category: '传闻地区',
      rarity: '',
      tags: ['语音提及', '毒花蝴蝶'],
      summary: '芃芃提及的地区，有很多带毒的花和蝴蝶，推测属辰王朝。',
      desc: '从芃芃口中得知，有很多带毒的花和蝴蝶，推测所属辰王朝。',
      fields: [
        { label: '类型', value: '地区（传闻）' },
        { label: '所属', value: '辰王朝（推测）' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'region-yunhaiyao',
      name: '云海遥',
      category: '传闻地区',
      rarity: '',
      tags: ['语音提及', '洛卿隐居'],
      summary: '洛卿的隐居地，一片高峰连绵的群山的统称，推测属辰王朝。',
      desc: '从洛卿口中得知的隐居地，一片高峰连绵的群山的统称，祭祀典仪的场所也在其中，推测所属辰王朝。',
      fields: [
        { label: '类型', value: '地区（传闻）' },
        { label: '所属', value: '辰王朝（推测）' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'region-bulanzeya',
      name: '布兰泽亚',
      category: '传闻地区',
      rarity: '',
      tags: ['语音提及', '罗吉亚帝国'],
      summary: '罗吉亚帝国所属地区之一，苍冬葡萄（又名夏日红）的原产地。',
      desc: '罗吉亚帝国所属地区之一，是特色经济作物苍冬葡萄（又名夏日红）的原产地。',
      fields: [
        { label: '类型', value: '地区（传闻）' },
        { label: '所属', value: '罗吉亚帝国' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'region-awaliandasenlin',
      name: '阿瓦利安大森林',
      category: '传闻地区',
      rarity: '',
      tags: ['语音提及', '高等精灵'],
      summary: '露米提及的森林，是纤羽叶的主要生长地。',
      desc: '从露米口中得知，是纤羽叶的主要生长地。',
      fields: [
        { label: '类型', value: '地区（传闻）' },
        { label: '所属', value: '阿瓦利安' }
      ],
      sections: [],
      verified: false
    }
  ]
};

export const affixCatalog = {
  notice: '词条释义持续整理中，以游戏内实际描述为准。',
  items: [
    {
      id: 'affix-poren',
      name: '破韧',
      category: '机制',
      rarity: '',
      tags: ['削韧', '控制'],
      summary: '削减目标韧性条；韧性清空后目标进入短时间硬直。',
      desc: '削减目标韧性条；韧性清空后目标进入短时间硬直，是打断首领技能的核心手段。',
      fields: [
        { label: '类型', value: '机制' },
        { label: '作用', value: '削韧 / 打断' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-baoji',
      name: '暴击',
      category: '输出',
      rarity: '',
      tags: ['伤害'],
      summary: '按暴击率判定，触发后按暴击伤害倍率结算。',
      desc: '攻击时按暴击率判定，触发后以暴击伤害倍率结算，可被减暴击抗性影响。',
      fields: [
        { label: '类型', value: '输出' },
        { label: '叠加', value: '暴击率 / 暴击伤害' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-zhuoshao',
      name: '灼烧',
      category: '减益',
      rarity: '',
      tags: ['火', '持续伤害'],
      summary: '火元素持续伤害，按层数结算。',
      desc: '火元素附着后触发的持续伤害，层数越高单跳伤害越高。',
      fields: [
        { label: '类型', value: '减益' },
        { label: '元素', value: '火' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-dongjie',
      name: '冰冻',
      category: '控制',
      rarity: '',
      tags: ['冰', '控制'],
      summary: '冰元素控制效果，冻结目标行动。',
      desc: '冰元素附着叠满后冻结目标，冻结期间受到的重击可能触发碎冰。',
      fields: [
        { label: '类型', value: '控制' },
        { label: '元素', value: '冰' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-gandian',
      name: '感电',
      category: '减益',
      rarity: '',
      tags: ['雷', '连锁'],
      summary: '雷元素触发连锁伤害，可传导至附近目标。',
      desc: '雷元素附着后触发的连锁伤害，潮湿环境下传导范围更大。',
      fields: [
        { label: '类型', value: '减益' },
        { label: '元素', value: '雷' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-hudun',
      name: '护盾',
      category: '增益',
      rarity: '',
      tags: ['生存'],
      summary: '吸收固定数值伤害，存在持续时间。',
      desc: '吸收固定数值伤害，护盾存在期间提升抗打断。',
      fields: [
        { label: '类型', value: '增益' },
        { label: '叠加', value: '取最高值' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-zengshang',
      name: '增伤',
      category: '增益',
      rarity: '',
      tags: ['伤害乘区'],
      summary: '按百分比提升造成的伤害。',
      desc: '按百分比提升造成的伤害，通常与攻击力加成处于不同乘区。',
      fields: [
        { label: '类型', value: '增益' },
        { label: '乘区', value: '增伤' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-jianfang',
      name: '减防',
      category: '减益',
      rarity: '',
      tags: ['防御'],
      summary: '降低目标防御力，提升队伍整体输出。',
      desc: '降低目标防御力，可与破甲类词条叠加，但有下限。',
      fields: [
        { label: '类型', value: '减益' },
        { label: '叠加', value: '有下限' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-jifei',
      name: '击飞',
      category: '控制',
      rarity: '',
      tags: ['控制', '位移'],
      summary: '将目标击退或挑空，打断蓄力动作。',
      desc: '将目标击退或挑空，可打断部分蓄力技能；对首领通常只造成削韧。',
      fields: [
        { label: '类型', value: '控制' },
        { label: '作用', value: '打断 / 位移' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-huifu',
      name: '治疗加成',
      category: '增益',
      rarity: '',
      tags: ['治疗'],
      summary: '提升治疗量与受治疗效果。',
      desc: '提升角色造成的治疗量，部分词条同时提升受到的治疗效果。',
      fields: [
        { label: '类型', value: '增益' },
        { label: '作用', value: '治疗量' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-yuansu',
      name: '元素附着',
      category: '机制',
      rarity: '',
      tags: ['元素', '反应'],
      summary: '攻击附带元素属性，为后续反应提供前置。',
      desc: '攻击附带元素属性，附着量与元素精通相关，是触发元素反应的前置条件。',
      fields: [
        { label: '类型', value: '机制' },
        { label: '相关', value: '元素反应' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'affix-chongneng',
      name: '充能',
      category: '机制',
      rarity: '',
      tags: ['能量', '大招'],
      summary: '恢复元素能量，加快终结技循环。',
      desc: '通过攻击、受击或队友技能恢复元素能量，充能效率影响终结技循环速度。',
      fields: [
        { label: '类型', value: '机制' },
        { label: '作用', value: '终结技能量' }
      ],
      sections: [],
      verified: false
    }
  ]
};

export const fishingCatalog = {
  notice: '钓鱼条目持续整理中。',
  items: [
    {
      id: 'fishing-caiji-yu',
      name: '彩鳍鱼',
      category: '鱼类',
      rarity: '普通',
      tags: ['浅滩', '日间'],
      summary: '浅滩常见鱼种，日间出没，可用于基础料理。',
      desc: '浅滩与河口常见，咬钩快，适合新手练手。',
      fields: [
        { label: '类型', value: '鱼类' },
        { label: '钓点', value: '浅滩' },
        { label: '时段', value: '日间' }
      ],
      sections: [{ title: '推荐饵料', text: '普通鱼饵即可，咬钩后快速提竿。' }],
      verified: false
    },
    {
      id: 'fishing-yinyu',
      name: '银鳞鱼',
      category: '鱼类',
      rarity: '稀有',
      tags: ['深水', '夜间'],
      summary: '深水区稀有鱼种，夜间更容易上钩。',
      desc: '深水区夜间出没，咬钩后有两次挣扎，需要耐心放线。',
      fields: [
        { label: '类型', value: '鱼类' },
        { label: '钓点', value: '深水' },
        { label: '时段', value: '夜间' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'fishing-jinlong',
      name: '金鳞龙鱼',
      category: '稀有鱼',
      rarity: '传说',
      tags: ['湖心', '雨天'],
      summary: '湖心区域传说鱼种，雨天出现概率提升。',
      desc: '湖心区域传说鱼种，需要高级鱼饵，挣扎强度高。',
      fields: [
        { label: '类型', value: '稀有鱼' },
        { label: '钓点', value: '湖心' },
        { label: '时段', value: '雨天' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'fishing-putong-yuer',
      name: '普通鱼饵',
      category: '鱼饵',
      rarity: '普通',
      tags: ['消耗品'],
      summary: '基础鱼饵，适用于浅滩与近岸钓点。',
      desc: '基础鱼饵，可在杂货铺购买或通过采集制作。',
      fields: [
        { label: '类型', value: '鱼饵' },
        { label: '适用', value: '浅滩 / 近岸' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'fishing-gaoji-yugan',
      name: '高级鱼竿',
      category: '鱼竿',
      rarity: '稀有',
      tags: ['工具'],
      summary: '提升抛竿距离与稀有鱼概率。',
      desc: '高级鱼竿，抛竿距离更远，稀有鱼咬钩概率小幅提升。',
      fields: [
        { label: '类型', value: '鱼竿' },
        { label: '效果', value: '抛竿距离 / 稀有概率' }
      ],
      sections: [],
      verified: false
    },
    {
      id: 'fishing-laji',
      name: '水草团',
      category: '杂物',
      rarity: '普通',
      tags: ['垃圾'],
      summary: '钓鱼时可能钓上的杂物，可分解为基础材料。',
      desc: '钓鱼时可能钓上的杂物，分解后获得纤维等基础材料。',
      fields: [
        { label: '类型', value: '杂物' },
        { label: '用途', value: '分解' }
      ],
      sections: [],
      verified: false
    }
  ]
};

// 星裔兄妹曾以骨架占位条目收录（无定位/稀有度数据）；随 SR/SSR 稀有度体系上线移除，待实机数据齐全后再补。
export const characterSupplement = {
  notice: '',
  items: []
};

// 灵子手工补充（2026-11-28）：此身为枪(10098)/桃芳春笺(10123) 为公测新增四星灵子，
// BWIKI SMW 索引尚未收录（collect-bwiki 灵子 75 条）→ 手工条目兜底，数据取自 promilia.wiki
// 国服公测目录（scripts/collect-promilia-soulessence.mjs 同源采集）。catalog.js 按名称去重合并，
// BWIKI 收录后 wiki 条目自动优先，本表条目让位。图标为 promilia catalog-thumbs 直链（同上脚本）。
export const spiritSupplement = {
  notice: '公测新灵子先行收录（promilia.wiki 口径），BWIKI 收录后自动切换 wiki 数据。',
  items: [
    {
      id: 'spirit-d9061e7fd9',
      name: '此身为枪',
      category: '爆发',
      rarity: 'SR',
      tags: ['攻击加成'],
      summary: '爆发 · SR · 攻击加成',
      desc: '二人的理想终将化作枪锋，开辟道路，一往无前。 既然如此，我何惜此身？；技能：携带者每次施放重击命中敌方后，自身重击伤害提高8.6%，持续4秒。',
      icon: 'https://promilia.wiki/media/catalog-thumbs/d9235f0d88f826bef7ccd28476f48f3144ec7ce2b362deeb6806abaec0e96f7f.webp',
      verified: true
    },
    {
      id: 'spirit-b44ad8b1f5',
      name: '桃芳春笺',
      category: '猛攻',
      rarity: 'SR',
      tags: ['攻击加成'],
      summary: '猛攻 · SR · 攻击加成',
      desc: '桃红的笺纸随风摇曳。 少女欲说还休，面颊绯红。 她想要传递的话语，究竟为何？；技能：携带者造成风超限伤害时，自身风属性伤害提高10%，持续12秒。',
      icon: 'https://promilia.wiki/media/catalog-thumbs/66d044993776ca87a0941c937c8dcfa0e931800ce52afcd978d4d5ec10c7630e.webp',
      verified: true
    }
  ]
};

// 熔焰烬龙 NO.195 / 祛影之翼 NO.175：竞品实机图鉴收录，BWIKI 未收录 → 手工骨架条目。
export const qiboSupplement = {
  notice: '实机资料整理中，元素与技能持续补全。',
  items: [
    {
      id: 'qi-manual-rongyanjinlong',
      name: '熔焰烬龙',
      title: '实机补充',
      category: '图鉴收录',
      element: 'unknown',
      kind: '实机补充',
      habitat: '资料整理中',
      usage: ['战斗'],
      stages: ['一阶', '二阶', '三阶'],
      role: '待补充',
      rarity: '未知',
      tags: [],
      summary: '实机图鉴 NO.195，资料整理中。',
      desc: '实机图鉴 NO.195（编号逆序稀有段），资料整理中。',
      fields: [],
      sections: [],
      icon: '',
      verified: false,
      skills: []
    },
    {
      id: 'qi-manual-quyingzhiyi',
      name: '祛影之翼',
      title: '实机补充',
      category: '图鉴收录',
      element: 'unknown',
      kind: '实机补充',
      habitat: '资料整理中',
      usage: ['战斗'],
      stages: ['一阶', '二阶', '三阶'],
      role: '待补充',
      rarity: '未知',
      tags: [],
      summary: '实机图鉴 NO.175，影蝠（NO.174）Lv.60 进化形态，资料整理中。',
      desc: '实机图鉴 NO.175，影蝠（NO.174）Lv.60 进化形态，资料整理中。',
      fields: [],
      sections: [],
      icon: '',
      verified: false,
      skills: []
    },
    // R2-5 补录（2026-11-05）：菜鸡（特殊）/苗鸡（特殊）为 BWIKI 新增「特殊个体」页面，
    // SMW ask 索引尚未收录（collect 抓 205），此处手工并入；SMW 收录后由 wiki 侧条目去重替代。
    {
      id: 'qi-manual-caiji-special',
      name: '菜鸡（特殊）',
      title: '特殊个体',
      category: '图鉴收录',
      element: 'grove',
      kind: '特殊个体',
      habitat: '异生类·羽形族·成熟期·耕作',
      usage: ['战斗', '家园耕作'],
      stages: ['成熟期'],
      role: '待补充',
      rarity: '未知',
      tags: ['异生类·羽形族', '特殊个体'],
      summary: '头冠形似绿叶蔬菜，受惊可能脱落但很快长回；紧急时刻能迅速旋转，螺旋升空起飞（三测数据）。',
      desc: '头冠形似绿叶蔬菜，如果受到惊吓，头冠可能会被吓到脱落，但很快就能长回。头冠不仅仅是菜鸡的装饰，更是重要的逃生手段，在紧急时刻能够迅速旋转，螺旋升空起飞。',
      fields: [
        { label: '种族', value: '异生类·羽形族' },
        { label: '阶段', value: '成熟期' },
        { label: '身高', value: '175cm' },
        { label: '体型', value: '中' },
        { label: '家园工种', value: '耕作' },
        { label: '掉落素材', value: '斑斓飞羽、锋锐利喙、新鲜的蛋' },
        { label: '实装版本', value: '二测' },
        { label: '特性·大叶植物', value: '施放奇波特技后，恢复自身14%生命值上限的生命值，并使自身攻击力提高20%，持续6秒。' }
      ],
      sections: [],
      icon: '',
      // BWIKI 奇波一览 NO.13A（CBT3 编码 500298）：星彩个体（data-param6=是）
      starColor: true,
      verified: true,
      skills: []
    },
    {
      id: 'qi-manual-miaoji-special',
      name: '苗鸡（特殊）',
      title: '特殊个体',
      category: '图鉴收录',
      element: 'grove',
      kind: '特殊个体',
      habitat: '异生类·羽形族·幼年期·耕作',
      usage: ['战斗', '家园耕作'],
      stages: ['幼年期'],
      role: '待补充',
      rarity: '未知',
      tags: ['异生类·羽形族', '特殊个体'],
      summary: '形似蔬菜的奇波，喜欢待在土里；生气会撞人但无杀伤力，蔬菜部分不能脱离本体（三测数据）。',
      desc: '形似蔬菜的奇波，喜欢待在土里。平时脾气很好，生气的时候会撞人，但没有杀伤力。据说苗鸡的蔬菜部分不能脱离本体，一旦脱离，苗鸡可能会永远倒地不起。',
      fields: [
        { label: '种族', value: '异生类·羽形族' },
        { label: '阶段', value: '幼年期' },
        { label: '身高', value: '55cm' },
        { label: '体型', value: '小' },
        { label: '家园工种', value: '耕作' },
        { label: '掉落素材', value: '斑斓飞羽、锋锐利喙、新鲜的蛋' },
        { label: '实装版本', value: '二测' },
        { label: '特性·大叶植物', value: '施放奇波特技后，恢复自身14%生命值上限的生命值，并使自身攻击力提高20%，持续6秒。' }
      ],
      sections: [],
      icon: '',
      // BWIKI 奇波一览 NO.12A（CBT3 编码 500297）：星彩个体（data-param6=是）
      starColor: true,
      verified: true,
      skills: []
    }
  ]
};

export { NOTICE as MANUAL_NOTICE };
