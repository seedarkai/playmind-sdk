import {
  createGameplayAtom,
  quantizeVector,
  type SgmqGameplayAtom,
  type SgmqInputMode,
  type SgmqObjectiveMode,
  type SgmqProgressionMode,
  type SgmqSocialMode,
  type SgmqSpatialMode,
  type SgmqStructuralContract,
  type SgmqTemporalMode,
  type SgmqVector,
  type SgmqWorldRole,
} from "./quantization";

export interface SgmqGameplayCore {
  id: string;
  familyId: string;
  ordinal: number;
  label: string;
}

export interface SgmqGameplayFamily {
  id: string;
  label: string;
  coreLabels: readonly string[];
  prior: Partial<SgmqVector>;
  contract: SgmqStructuralContract;
  produces: readonly string[];
  consumes: readonly string[];
}

function contract(input: {
  inputModes: SgmqInputMode[];
  spatialModes: SgmqSpatialMode[];
  temporalModes: SgmqTemporalMode[];
  objectiveModes: SgmqObjectiveMode[];
  progressionModes: SgmqProgressionMode[];
  socialModes: SgmqSocialMode[];
  worldRoles: SgmqWorldRole[];
  runtimeCost: number;
}): SgmqStructuralContract {
  return input;
}

export const SGMQ_GAMEPLAY_FAMILIES: readonly SgmqGameplayFamily[] = [
  {
    id: "G01",
    label: "方块、匹配与合并",
    coreLabels: [
      "重力下落方块", "交换三消", "点击二消/爆破", "三牌入槽消除",
      "数字滑动合并", "物品链式合成进化", "泡泡瞄准消除", "弹珠链/祖玛式消除",
      "液体或颜色分层排序", "多格形状填板", "六边形连线消除", "相邻块坍塌清场",
    ],
    prior: {
      reflex: 45, precision: 60, timing: 45, motorLoad: 35, planning: 65, memory: 35,
      randomness: 35, hiddenInformation: 10, resourceEconomy: 20, stateComplexity: 55,
      ruleDensity: 45, emergence: 40, creativity: 20, socialDependency: 10, masteryDepth: 70,
      sessionContinuity: 30, worldPersistence: 20, emotionalIntensity: 45,
    },
    contract: contract({
      inputModes: ["tap", "swipe", "drag"], spatialModes: ["board"], temporalModes: ["turn", "real-time"],
      objectiveModes: ["clear", "collect"], progressionModes: ["mastery", "chapter", "collection"],
      socialModes: ["solo", "async"], worldRoles: ["portable-activity", "venue-activity"], runtimeCost: 24,
    }),
    produces: ["score", "matched-resource", "collection-item"],
    consumes: ["move", "life"],
  },
  {
    id: "G02",
    label: "逻辑、观察与文字",
    coreLabels: [
      "数字滑块复原", "推箱子", "扫雷", "十字翻灯", "数织/Nonogram", "数独",
      "迷宫寻路", "管道或电路连通", "隐藏物品搜索", "找不同", "翻牌记忆配对", "拼词、填字与字谜",
    ],
    prior: {
      reflex: 20, precision: 55, timing: 20, motorLoad: 25, planning: 80, memory: 65,
      randomness: 20, hiddenInformation: 45, resourceEconomy: 10, stateComplexity: 55,
      ruleDensity: 60, emergence: 30, creativity: 25, socialDependency: 5, masteryDepth: 75,
      sessionContinuity: 25, worldPersistence: 10, emotionalIntensity: 35,
    },
    contract: contract({
      inputModes: ["tap", "swipe", "directional", "text"], spatialModes: ["board", "abstract"],
      temporalModes: ["turn"], objectiveModes: ["clear", "reach", "learn"],
      progressionModes: ["mastery", "chapter"], socialModes: ["solo", "async"],
      worldRoles: ["portable-activity", "learning-world"], runtimeCost: 18,
    }),
    produces: ["score", "clue", "knowledge-token"],
    consumes: ["move", "hint"],
  },
  {
    id: "G03",
    label: "物理、拼装与工程",
    coreLabels: [
      "拼图", "七巧板/轮廓拼合", "堆叠平衡", "割绳与重力传递", "连锁机关/Rube Goldberg",
      "桥梁承重建造", "画线引导物理", "定向爆破与拆除", "反弹、折射与弹道解谜",
      "螺丝、插销与缠绕拆解", "机械、玩具或车辆组装", "收纳、装箱与空间整理",
    ],
    prior: {
      reflex: 35, precision: 70, timing: 45, motorLoad: 55, planning: 65, memory: 25,
      randomness: 30, hiddenInformation: 10, resourceEconomy: 30, stateComplexity: 65,
      ruleDensity: 55, emergence: 70, creativity: 60, socialDependency: 10, masteryDepth: 70,
      sessionContinuity: 30, worldPersistence: 25, emotionalIntensity: 45,
    },
    contract: contract({
      inputModes: ["drag", "aim", "tap"], spatialModes: ["board", "plane-2d", "room-3d"],
      temporalModes: ["turn", "real-time"], objectiveModes: ["clear", "create", "optimize"],
      progressionModes: ["mastery", "build", "chapter"], socialModes: ["solo", "async", "creator"],
      worldRoles: ["portable-activity", "personal-world"], runtimeCost: 42,
    }),
    produces: ["score", "built-object", "design-rating"],
    consumes: ["material", "attempt"],
  },
  {
    id: "G04",
    label: "平台、移动与穿越",
    coreLabels: [
      "经典横版平台冒险", "精准平台跳跃", "自动前进跑酷", "三线换道跑酷", "自由跑酷与翻越",
      "垂直攀爬", "钩索摆荡", "无尽下落与落点控制", "迷宫追逐", "收集探索/Collectathon",
      "护送式穿越", "障碍竞速/Obby",
    ],
    prior: {
      reflex: 85, precision: 80, timing: 75, motorLoad: 75, planning: 35, memory: 20,
      randomness: 40, hiddenInformation: 10, resourceEconomy: 15, stateComplexity: 50,
      ruleDensity: 35, emergence: 45, creativity: 20, socialDependency: 20, masteryDepth: 85,
      sessionContinuity: 40, worldPersistence: 25, emotionalIntensity: 70,
    },
    contract: contract({
      inputModes: ["directional", "tap", "hold", "swipe"],
      spatialModes: ["lane", "plane-2d", "world-3d"], temporalModes: ["real-time"],
      objectiveModes: ["reach", "collect", "survive"], progressionModes: ["mastery", "chapter"],
      socialModes: ["solo", "async", "pvp"], worldRoles: ["portable-activity", "venue-activity"], runtimeCost: 52,
    }),
    produces: ["score", "route-progress", "collection-item"],
    consumes: ["life", "stamina"],
  },
  {
    id: "G05",
    label: "射击与弹道战斗",
    coreLabels: [
      "固定屏幕射击", "横向或纵向卷轴射击", "弹幕躲避", "自动攻击/Bullet Heaven", "双摇杆射击",
      "第一人称射击", "第三人称射击", "轨道射击", "狙击与观察射击", "掩体射击",
      "抛物线火炮对战", "搜集撤离射击",
    ],
    prior: {
      reflex: 90, precision: 85, timing: 80, motorLoad: 80, planning: 45, memory: 20,
      randomness: 50, hiddenInformation: 25, resourceEconomy: 35, stateComplexity: 65,
      ruleDensity: 55, emergence: 55, creativity: 20, socialDependency: 45, masteryDepth: 90,
      sessionContinuity: 45, worldPersistence: 25, emotionalIntensity: 85,
    },
    contract: contract({
      inputModes: ["directional", "aim", "tap", "hold", "multi-touch"],
      spatialModes: ["lane", "plane-2d", "room-3d", "world-3d", "first-person"],
      temporalModes: ["real-time"], objectiveModes: ["defeat", "survive", "collect"],
      progressionModes: ["mastery", "chapter", "collection"], socialModes: ["solo", "coop", "pvp", "async"],
      worldRoles: ["portable-activity", "venue-activity"], runtimeCost: 68,
    }),
    produces: ["score", "combat-loot", "rank"],
    consumes: ["health", "ammo", "stamina"],
  },
  {
    id: "G06",
    label: "近战、格斗与动作 RPG",
    coreLabels: [
      "俯视角竞技场近战", "2D 对战格斗", "3D 空间格斗", "横版清关格斗", "砍杀/Hack and Slash",
      "连招型角色动作", "Souls-like 闪避与格挡决斗", "Boss Rush", "实时动作 RPG", "回合制 RPG",
      "地牢探索与战利品", "Roguelike 随机冒险",
    ],
    prior: {
      reflex: 85, precision: 75, timing: 80, motorLoad: 75, planning: 60, memory: 40,
      randomness: 45, hiddenInformation: 25, resourceEconomy: 55, stateComplexity: 75,
      ruleDensity: 70, emergence: 65, creativity: 30, socialDependency: 40, masteryDepth: 95,
      sessionContinuity: 70, worldPersistence: 55, emotionalIntensity: 85,
    },
    contract: contract({
      inputModes: ["directional", "tap", "hold", "timing", "multi-touch"],
      spatialModes: ["plane-2d", "room-3d", "world-3d"], temporalModes: ["real-time", "turn", "hybrid"],
      objectiveModes: ["defeat", "survive", "collect"], progressionModes: ["mastery", "chapter", "collection", "narrative"],
      socialModes: ["solo", "coop", "pvp"], worldRoles: ["portable-activity", "personal-world"], runtimeCost: 72,
    }),
    produces: ["combat-loot", "experience", "story-progress"],
    consumes: ["health", "stamina", "equipment"],
  },
  {
    id: "G07",
    label: "生存、潜行与冒险",
    coreLabels: [
      "资源压力生存", "生存恐怖", "潜行渗透", "盗窃/Heist 规划执行", "追逐逃生", "定点寻宝",
      "开放探索与秘密发现", "能力解锁式 Metroidvania", "多解法沉浸模拟", "追踪与狩猎", "灾害救援", "区域撤离与营救",
    ],
    prior: {
      reflex: 65, precision: 55, timing: 60, motorLoad: 55, planning: 75, memory: 55,
      randomness: 65, hiddenInformation: 70, resourceEconomy: 70, stateComplexity: 80,
      ruleDensity: 65, emergence: 85, creativity: 45, socialDependency: 30, masteryDepth: 80,
      sessionContinuity: 80, worldPersistence: 75, emotionalIntensity: 80,
    },
    contract: contract({
      inputModes: ["directional", "aim", "tap", "hold"], spatialModes: ["room-3d", "world-3d", "first-person"],
      temporalModes: ["real-time", "hybrid"], objectiveModes: ["survive", "reach", "collect"],
      progressionModes: ["chapter", "build", "collection", "narrative", "world"],
      socialModes: ["solo", "coop", "async"], worldRoles: ["personal-world", "big-world"], runtimeCost: 74,
    }),
    produces: ["survival-resource", "clue", "world-progress"],
    consumes: ["health", "stamina", "supply"],
  },
  {
    id: "G08",
    label: "策略、战术与防守",
    coreLabels: [
      "塔防", "路线/兵线对冲", "即时战略", "回合制战术", "自动战斗棋", "MOBA 轻量对局",
      "基地建造防守", "区域控制与占点", "4X 探索扩张经营征服", "大战略", "卡组驱动战术", "预编程移动与行动队列",
    ],
    prior: {
      reflex: 35, precision: 35, timing: 40, motorLoad: 25, planning: 95, memory: 70,
      randomness: 50, hiddenInformation: 65, resourceEconomy: 85, stateComplexity: 90,
      ruleDensity: 85, emergence: 95, creativity: 55, socialDependency: 60, masteryDepth: 95,
      sessionContinuity: 75, worldPersistence: 70, emotionalIntensity: 65,
    },
    contract: contract({
      inputModes: ["tap", "drag", "directional"], spatialModes: ["board", "plane-2d", "world-3d"],
      temporalModes: ["turn", "real-time", "hybrid"], objectiveModes: ["defeat", "optimize", "survive"],
      progressionModes: ["mastery", "build", "economy", "world"], socialModes: ["solo", "coop", "pvp", "async"],
      worldRoles: ["portable-activity", "personal-world", "big-world"], runtimeCost: 64,
    }),
    produces: ["territory", "strategy-resource", "rank"],
    consumes: ["unit", "energy", "currency"],
  },
  {
    id: "G09",
    label: "卡牌、棋盘与桌游",
    coreLabels: [
      "单人纸牌", "墩牌/Trick-taking", "出完手牌/Shedding", "局内卡组构筑", "集换式卡牌对战",
      "国际象棋式战棋", "跳棋", "黑白棋/围地", "麻将组合", "多米诺骨牌", "骰子赛道与风险管理", "工人放置、竞拍与交易",
    ],
    prior: {
      reflex: 25, precision: 40, timing: 25, motorLoad: 20, planning: 90, memory: 75,
      randomness: 55, hiddenInformation: 80, resourceEconomy: 70, stateComplexity: 85,
      ruleDensity: 90, emergence: 90, creativity: 50, socialDependency: 65, masteryDepth: 95,
      sessionContinuity: 55, worldPersistence: 30, emotionalIntensity: 55,
    },
    contract: contract({
      inputModes: ["tap", "drag"], spatialModes: ["board", "abstract"], temporalModes: ["turn"],
      objectiveModes: ["clear", "defeat", "optimize", "collect"],
      progressionModes: ["mastery", "collection", "economy"], socialModes: ["solo", "async", "pvp", "coop"],
      worldRoles: ["portable-activity", "venue-activity"], runtimeCost: 28,
    }),
    produces: ["rank", "card", "currency"],
    consumes: ["turn", "card", "currency"],
  },
  {
    id: "G10",
    label: "球类与精准运动",
    coreLabels: [
      "篮球投射与对抗", "足球射门与比赛", "台球/斯诺克", "保龄球", "高尔夫与迷你高尔夫", "网球",
      "乒乓球", "羽毛球", "棒球", "飞镖", "射箭", "排球",
    ],
    prior: {
      reflex: 75, precision: 90, timing: 85, motorLoad: 70, planning: 45, memory: 20,
      randomness: 35, hiddenInformation: 10, resourceEconomy: 15, stateComplexity: 55,
      ruleDensity: 50, emergence: 45, creativity: 15, socialDependency: 55, masteryDepth: 90,
      sessionContinuity: 40, worldPersistence: 20, emotionalIntensity: 75,
    },
    contract: contract({
      inputModes: ["aim", "timing", "drag", "directional"], spatialModes: ["plane-2d", "room-3d", "world-3d"],
      temporalModes: ["real-time", "turn"], objectiveModes: ["defeat", "optimize"],
      progressionModes: ["mastery", "chapter"], socialModes: ["solo", "async", "pvp", "coop"],
      worldRoles: ["venue-activity", "portable-activity"], runtimeCost: 48,
    }),
    produces: ["score", "rank", "skill-token"],
    consumes: ["attempt", "stamina"],
  },
  {
    id: "G11",
    label: "赛车、载具与交通",
    coreLabels: [
      "圈速赛车", "冲刺/计时赛", "漂移积分赛", "卡丁车道具对战", "越野驾驶", "摩托竞速",
      "单车、滑板与特技", "停车挑战", "货运与接送路线", "火车调度与驾驶", "船舶、帆船与航海", "飞行、起降与空中穿门",
    ],
    prior: {
      reflex: 80, precision: 75, timing: 70, motorLoad: 75, planning: 55, memory: 30,
      randomness: 45, hiddenInformation: 15, resourceEconomy: 45, stateComplexity: 70,
      ruleDensity: 55, emergence: 60, creativity: 25, socialDependency: 40, masteryDepth: 85,
      sessionContinuity: 55, worldPersistence: 50, emotionalIntensity: 80,
    },
    contract: contract({
      inputModes: ["directional", "hold", "timing", "multi-touch"],
      spatialModes: ["lane", "world-3d", "first-person"], temporalModes: ["real-time"],
      objectiveModes: ["reach", "optimize", "serve"], progressionModes: ["mastery", "chapter", "economy", "collection"],
      socialModes: ["solo", "async", "pvp", "coop"], worldRoles: ["venue-activity", "big-world"], runtimeCost: 62,
    }),
    produces: ["score", "delivery", "currency", "rank"],
    consumes: ["fuel", "time", "cargo"],
  },
  {
    id: "G12",
    label: "音乐、节拍与表演",
    coreLabels: [
      "多轨节拍点击", "单点脉冲节拍", "长按、滑键与连音", "鼓点模拟", "钢琴记忆演奏", "舞蹈节拍判定",
      "卡拉 OK 音高评分", "DJ 混音与转场", "旋律复述", "多人乐队协作", "编舞与动作排序", "节奏驱动战斗",
    ],
    prior: {
      reflex: 75, precision: 85, timing: 100, motorLoad: 70, planning: 40, memory: 55,
      randomness: 20, hiddenInformation: 10, resourceEconomy: 10, stateComplexity: 60,
      ruleDensity: 45, emergence: 45, creativity: 65, socialDependency: 55, masteryDepth: 90,
      sessionContinuity: 45, worldPersistence: 25, emotionalIntensity: 90,
    },
    contract: contract({
      inputModes: ["timing", "tap", "hold", "swipe", "voice", "multi-touch"],
      spatialModes: ["lane", "abstract", "room-3d"], temporalModes: ["real-time"],
      objectiveModes: ["clear", "express", "defeat"], progressionModes: ["mastery", "collection", "relationship"],
      socialModes: ["solo", "async", "coop", "pvp", "shared-world"], worldRoles: ["venue-activity", "big-world"], runtimeCost: 46,
    }),
    produces: ["score", "performance-rating", "audience-mood"],
    consumes: ["song", "stamina"],
  },
  {
    id: "G13",
    label: "换装、美妆与创作",
    coreLabels: [
      "换装搭配", "化妆", "发型设计", "美甲", "纹身与图案设计", "捏脸与身体定制",
      "室内设计", "房屋翻新", "花园与景观设计", "绘画与填色", "服装设计、裁剪与缝制", "摄影、构图与短视频创作",
    ],
    prior: {
      reflex: 20, precision: 70, timing: 25, motorLoad: 45, planning: 55, memory: 30,
      randomness: 15, hiddenInformation: 10, resourceEconomy: 35, stateComplexity: 55,
      ruleDensity: 40, emergence: 50, creativity: 100, socialDependency: 35, masteryDepth: 70,
      sessionContinuity: 65, worldPersistence: 90, emotionalIntensity: 65,
    },
    contract: contract({
      inputModes: ["tap", "drag", "swipe"], spatialModes: ["abstract", "board", "room-3d", "world-3d"],
      temporalModes: ["turn", "real-time"], objectiveModes: ["create", "express", "optimize"],
      progressionModes: ["collection", "build", "world", "mastery"], socialModes: ["solo", "async", "creator", "shared-world"],
      worldRoles: ["personal-world", "venue-activity"], runtimeCost: 44,
    }),
    produces: ["appearance", "built-object", "design-rating", "creator-asset"],
    consumes: ["material", "cosmetic", "brief"],
  },
  {
    id: "G14",
    label: "烹饪、服务与职业模拟",
    coreLabels: [
      "火候烹饪", "食材切配与组装", "摆盘设计", "餐厅排队服务", "咖啡师与饮品制作", "零售收银与补货",
      "理发/美容院经营", "医疗、护理与手术", "清洁、维修与修复", "快递、仓储与物流", "工厂岗位与工序协作", "酒店接待与客房服务",
    ],
    prior: {
      reflex: 55, precision: 65, timing: 75, motorLoad: 50, planning: 70, memory: 60,
      randomness: 40, hiddenInformation: 35, resourceEconomy: 85, stateComplexity: 80,
      ruleDensity: 70, emergence: 75, creativity: 55, socialDependency: 45, masteryDepth: 80,
      sessionContinuity: 80, worldPersistence: 90, emotionalIntensity: 70,
    },
    contract: contract({
      inputModes: ["tap", "drag", "timing", "directional"], spatialModes: ["board", "room-3d", "world-3d"],
      temporalModes: ["real-time", "hybrid"], objectiveModes: ["serve", "optimize", "create"],
      progressionModes: ["economy", "build", "mastery", "world"], socialModes: ["solo", "coop", "async", "shared-world"],
      worldRoles: ["persistent-business", "venue-activity", "personal-world"], runtimeCost: 50,
    }),
    produces: ["currency", "service-rating", "crafted-item", "customer-relationship"],
    consumes: ["ingredient", "customer-order", "material", "time"],
  },
  {
    id: "G15",
    label: "农场、宠物与自然",
    coreLabels: [
      "作物种植周期", "牧场与繁育", "宠物需求照料", "宠物训练", "兽医诊疗", "野生动物救助",
      "水族箱生态", "钓鱼", "养蜂与采集", "动物园与栖息地", "园艺与微型生态", "动物身份角色扮演",
    ],
    prior: {
      reflex: 35, precision: 50, timing: 45, motorLoad: 35, planning: 70, memory: 50,
      randomness: 50, hiddenInformation: 25, resourceEconomy: 80, stateComplexity: 75,
      ruleDensity: 65, emergence: 85, creativity: 65, socialDependency: 35, masteryDepth: 80,
      sessionContinuity: 95, worldPersistence: 100, emotionalIntensity: 75,
    },
    contract: contract({
      inputModes: ["tap", "drag", "directional", "timing"], spatialModes: ["board", "room-3d", "world-3d"],
      temporalModes: ["real-time", "idle", "hybrid"], objectiveModes: ["collect", "serve", "optimize", "create"],
      progressionModes: ["relationship", "collection", "economy", "world"], socialModes: ["solo", "async", "coop", "shared-world"],
      worldRoles: ["personal-world", "persistent-business", "big-world"], runtimeCost: 48,
    }),
    produces: ["crop", "ingredient", "care-item", "companion-bond", "natural-resource"],
    consumes: ["care-item", "time", "feed", "material"],
  },
  {
    id: "G16",
    label: "经营、建设与经济",
    coreLabels: [
      "Tycoon 经营扩张", "城市建造", "殖民地模拟", "God Game 宏观干预", "资源生产与供应链", "自动化工厂",
      "交通网络规划", "主题公园经营", "房产购买、出租与翻修", "采矿与地下扩张", "生存制造与基地建设", "沙盒世界建造",
    ],
    prior: {
      reflex: 25, precision: 35, timing: 35, motorLoad: 25, planning: 95, memory: 60,
      randomness: 55, hiddenInformation: 50, resourceEconomy: 100, stateComplexity: 95,
      ruleDensity: 85, emergence: 100, creativity: 85, socialDependency: 55, masteryDepth: 95,
      sessionContinuity: 100, worldPersistence: 100, emotionalIntensity: 75,
    },
    contract: contract({
      inputModes: ["tap", "drag", "directional"], spatialModes: ["board", "world-3d"],
      temporalModes: ["real-time", "idle", "hybrid"], objectiveModes: ["optimize", "create", "survive"],
      progressionModes: ["economy", "build", "world", "collection"], socialModes: ["solo", "async", "coop", "shared-world", "creator"],
      worldRoles: ["persistent-business", "personal-world", "big-world"], runtimeCost: 66,
    }),
    produces: ["currency", "material", "built-object", "territory", "world-progress"],
    consumes: ["currency", "material", "energy", "time"],
  },
  {
    id: "G17",
    label: "叙事、关系与角色扮演",
    coreLabels: [
      "视觉小说", "文字互动小说", "分支选择冒险", "点击式冒险", "侦探调查与证据推理", "关系/约会模拟",
      "日常生活模拟", "职业人生角色扮演", "开放世界角色扮演", "家族与跨代 Legacy", "AI 陪伴对话与共同活动", "动态任务与涌现叙事",
    ],
    prior: {
      reflex: 20, precision: 25, timing: 20, motorLoad: 15, planning: 65, memory: 70,
      randomness: 45, hiddenInformation: 75, resourceEconomy: 35, stateComplexity: 75,
      ruleDensity: 65, emergence: 90, creativity: 80, socialDependency: 70, masteryDepth: 70,
      sessionContinuity: 100, worldPersistence: 95, emotionalIntensity: 95,
    },
    contract: contract({
      inputModes: ["tap", "text", "voice", "directional"], spatialModes: ["abstract", "room-3d", "world-3d"],
      temporalModes: ["turn", "real-time", "hybrid"], objectiveModes: ["reach", "socialize", "express", "collect"],
      progressionModes: ["narrative", "relationship", "world", "collection"],
      socialModes: ["solo", "async", "shared-world", "creator"], worldRoles: ["personal-world", "big-world"], runtimeCost: 58,
    }),
    produces: ["story-progress", "relationship", "memory", "quest"],
    consumes: ["clue", "choice", "relationship", "time"],
  },
  {
    id: "G18",
    label: "多人、社交与派对",
    coreLabels: [
      "捉迷藏", "追逐/Tag", "Prop Hunt 物品伪装", "社交推理与隐藏身份", "非对称 1 对多", "双人同步协作",
      "你画我猜", "多人答题派对", "击鼓传花/Hot Potato", "山丘之王", "夺旗与团队目标", "多轮派对锦标赛",
    ],
    prior: {
      reflex: 70, precision: 60, timing: 75, motorLoad: 65, planning: 55, memory: 50,
      randomness: 70, hiddenInformation: 80, resourceEconomy: 30, stateComplexity: 70,
      ruleDensity: 60, emergence: 90, creativity: 65, socialDependency: 100, masteryDepth: 75,
      sessionContinuity: 55, worldPersistence: 65, emotionalIntensity: 90,
    },
    contract: contract({
      inputModes: ["directional", "tap", "aim", "timing", "text", "voice"],
      spatialModes: ["board", "room-3d", "world-3d", "first-person"], temporalModes: ["real-time", "turn", "hybrid"],
      objectiveModes: ["socialize", "defeat", "survive", "express"], progressionModes: ["mastery", "relationship", "collection"],
      socialModes: ["coop", "pvp", "asymmetric", "shared-world", "async"],
      worldRoles: ["venue-activity", "big-world"], runtimeCost: 76,
    }),
    produces: ["relationship", "rank", "social-memory", "team-progress"],
    consumes: ["team-action", "time"],
  },
  {
    id: "G19",
    label: "放置、治愈与感官休闲",
    coreLabels: [
      "点击器", "离线放置增长", "合成放置", "虚拟伙伴桌面陪伴", "收藏图鉴", "ASMR 清洁与整理",
      "解压玩具与触觉模拟", "Cozy 装饰与日常布置", "日常习惯与签到养成", "摄影寻物", "无压力散步与观景", "无目标物理沙盒玩具",
    ],
    prior: {
      reflex: 25, precision: 40, timing: 30, motorLoad: 30, planning: 30, memory: 25,
      randomness: 45, hiddenInformation: 10, resourceEconomy: 55, stateComplexity: 45,
      ruleDensity: 30, emergence: 55, creativity: 70, socialDependency: 20, masteryDepth: 55,
      sessionContinuity: 90, worldPersistence: 80, emotionalIntensity: 55,
    },
    contract: contract({
      inputModes: ["tap", "drag", "swipe"], spatialModes: ["abstract", "board", "room-3d", "world-3d"],
      temporalModes: ["idle", "real-time", "turn"], objectiveModes: ["collect", "create", "express", "optimize"],
      progressionModes: ["collection", "relationship", "world", "economy"], socialModes: ["solo", "async", "shared-world"],
      worldRoles: ["portable-activity", "personal-world"], runtimeCost: 32,
    }),
    produces: ["currency", "collection-item", "mood", "companion-bond"],
    consumes: ["time", "care-item"],
  },
  {
    id: "G20",
    label: "学习、认知与现实技能",
    coreLabels: [
      "知识问答", "打字速度与准确率", "语言学习", "数学计算与逻辑", "编程与自动化解谜", "地理与地图识别",
      "音感训练", "拼写与词汇", "科学实验模拟", "驾驶/飞行规则训练", "财务与预算模拟", "协作式故事创作",
    ],
    prior: {
      reflex: 35, precision: 60, timing: 45, motorLoad: 40, planning: 85, memory: 85,
      randomness: 20, hiddenInformation: 30, resourceEconomy: 35, stateComplexity: 65,
      ruleDensity: 70, emergence: 45, creativity: 65, socialDependency: 35, masteryDepth: 80,
      sessionContinuity: 65, worldPersistence: 55, emotionalIntensity: 60,
    },
    contract: contract({
      inputModes: ["tap", "text", "voice", "drag", "directional"],
      spatialModes: ["abstract", "board", "room-3d", "world-3d"], temporalModes: ["turn", "real-time"],
      objectiveModes: ["learn", "clear", "create", "optimize"], progressionModes: ["mastery", "chapter", "collection"],
      socialModes: ["solo", "async", "coop", "creator"], worldRoles: ["learning-world", "portable-activity"], runtimeCost: 38,
    }),
    produces: ["knowledge-token", "skill-token", "score", "creator-asset"],
    consumes: ["question", "attempt", "time"],
  },
] as const;

export const SGMQ_GAMEPLAY_CORE_CATALOG: readonly SgmqGameplayCore[] = SGMQ_GAMEPLAY_FAMILIES.flatMap(
  (family) => family.coreLabels.map((label, index) => ({
    id: `${family.id}-${String(index + 1).padStart(2, "0")}`,
    familyId: family.id,
    ordinal: index + 1,
    label,
  })),
);

const FAMILY_BY_ID = new Map(SGMQ_GAMEPLAY_FAMILIES.map((family) => [family.id, family]));
const CORE_BY_ID = new Map(SGMQ_GAMEPLAY_CORE_CATALOG.map((core) => [core.id, core]));

export function gameplayCoreById(coreId: string) {
  return CORE_BY_ID.get(coreId) ?? null;
}

export function gameplayFamilyById(familyId: string) {
  return FAMILY_BY_ID.get(familyId) ?? null;
}

export function createFamilyPriorAtom(coreId: string): SgmqGameplayAtom {
  const core = gameplayCoreById(coreId);
  if (!core) throw new Error(`Unknown SGMQ gameplay core: ${coreId}`);
  const family = gameplayFamilyById(core.familyId);
  if (!family) throw new Error(`Unknown SGMQ gameplay family: ${core.familyId}`);
  return createGameplayAtom({
    id: core.id,
    familyId: core.familyId,
    label: core.label,
    vector: quantizeVector(family.prior, 20),
    contract: family.contract,
    produces: family.produces,
    consumes: family.consumes,
    calibrationSource: "family-prior",
    confidence: 0.35,
  });
}
