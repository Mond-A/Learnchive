/** Registry for the seven subject-tool families. */

export const SUBJECTS = [
  {
    id: "math",
    name: "数学",
    icon: "shapes",
    color: "var(--md-sys-color-primary)",
    description: "动态几何、函数图像、计算器、方程与错题分析",
    tools: [
      { id: "geometry", name: "动态几何", icon: "triangle", description: "拖动点、线与圆，观察长度、角度和关系" },
      { id: "functions", name: "函数图像", icon: "chart-spline", description: "一次、反比例、二次函数与多函数对比" },
      { id: "calculator", name: "数学计算器", icon: "calculator", description: "分数、根式、幂与代数表达式" },
      { id: "equations", name: "方程工具", icon: "equal", description: "一元一次/二次方程与步骤" },
      { id: "error", name: "错题分析", icon: "scan-search", description: "检查思路、生成变式并加入错题本" },
    ],
  },
  {
    id: "chinese",
    name: "语文",
    icon: "book-open-text",
    color: "var(--md-sys-color-tertiary)",
    description: "古诗词、古诗文赏析与文言文学习",
    tools: [
      { id: "poetry", name: "古诗词", icon: "scroll-text", description: "浏览、教材筛选、上下句和默写" },
      { id: "appreciation", name: "古诗文赏析", icon: "feather", description: "背景、意象、手法、主旨和名句" },
      { id: "classical", name: "文言文", icon: "languages", description: "逐句翻译、实词虚词、断句与测验" },
    ],
  },
  {
    id: "english",
    name: "英语",
    icon: "languages",
    color: "var(--md-sys-color-secondary)",
    description: "保留现有英语 AI 工具，新增语境填空",
    tools: [
      { id: "cloze", name: "语境填空", icon: "text-cursor-input", description: "单词、短语和语法形式填空" },
    ],
  },
  {
    id: "biology",
    name: "生物",
    icon: "microscope",
    color: "var(--md-sys-color-success)",
    description: "五个可交互的科学模拟实验",
    tools: [
      { id: "microscope", name: "显微镜观察", icon: "microscope", description: "调焦、放大和记录观察结果" },
      { id: "cells", name: "细胞观察", icon: "circle-dot", description: "植物细胞与动物细胞结构对比" },
      { id: "photosynthesis", name: "光合作用", icon: "sun", description: "光照、二氧化碳与气泡/淀粉实验" },
      { id: "respiration", name: "呼吸作用", icon: "wind", description: "温度、种子状态与气体变化" },
      { id: "ecosystem", name: "生态系统", icon: "trees", description: "食物链与种群数量变化" },
    ],
  },
  {
    id: "geography",
    name: "地理",
    icon: "globe-2",
    color: "var(--md-sys-color-primary)",
    description: "中国/世界识图、地形、气候、经纬度与填图",
    tools: [
      { id: "china", name: "中国地理", icon: "map", description: "省级行政区、省会、山脉、河流和地形区" },
      { id: "world", name: "世界地理", icon: "earth", description: "国家、首都、大洲和大洋" },
      { id: "terrain", name: "地形判读", icon: "mountain", description: "等高线、山谷、山脊、鞍部与剖面" },
      { id: "climate", name: "气候判读", icon: "cloud-sun", description: "气温曲线、降水柱状图与气候类型" },
      { id: "coordinates", name: "经纬度", icon: "crosshair", description: "经纬网读取、半球与温度带" },
      { id: "labeling", name: "地图填图", icon: "move", description: "把标签拖到正确的地理区域" },
    ],
  },
  {
    id: "history",
    name: "历史",
    icon: "landmark",
    color: "var(--md-sys-color-tertiary)",
    description: "交互时间轴与历史人物关系图",
    tools: [
      { id: "timeline", name: "历史时间轴", icon: "history", description: "缩放、筛选、排序和事件详情" },
      { id: "people", name: "人物关系图", icon: "network", description: "政治、军事、师承和亲属关系" },
    ],
  },
  {
    id: "physics",
    name: "物理",
    icon: "zap",
    color: "var(--md-sys-color-secondary)",
    description: "可搭建、可计算、可读数的直流电学实验室",
    tools: [
      { id: "circuit", name: "电学实验室", icon: "circuit-board", description: "串联、并联、电表、欧姆定律与电功率" },
    ],
  },
];

export function getSubject(id) {
  return SUBJECTS.find((subject) => subject.id === id) || null;
}

export function getTool(subjectId, toolId) {
  const subject = getSubject(subjectId);
  return subject && subject.tools.find((tool) => tool.id === toolId) || null;
}

export const SUBJECT_IDS = SUBJECTS.map((subject) => subject.id);
