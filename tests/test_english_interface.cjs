const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root={window:{},console};vm.createContext(root);
for(const file of ['english-catalog.js','contest-translations.js','english-extra.js'])
  vm.runInContext(fs.readFileSync(`frontend/${file}`,'utf8'),root);
const {ContestTranslations, JingxuEnglishExtra, JingxuEnglishPatterns}=root.window;
const translate=value=>JingxuEnglishExtra[value]||ContestTranslations.translate(value)||JingxuEnglishPatterns(value)||value;
const examples=[
  '累计 0 条记录 · 0 个竞赛 · 实际投入 0 小时。最近28天没有完整记录的7天窗口，保留当前预算；零散记录仅供训练内容参考，不外推每周投入。',
  '大二 · Computer science：以下方向与你的画像有相关基础。',
  '画像中的「python」与该竞赛方向相关。',
  '参考预算为每周 6 小时。自报完成指数：暂无足够记录，不代表成果验收通过率。',
  '系统建议 2026-12-01 至 2027-02-22 · 每周 6 小时。可修改开始和结束日期。',
  'W01 · 基础与工具 · 拆解与基线 · 进行中',
  '2026-12-01，数学建模 · CUMCM W01 基础与工具 · 拆解与基线，完成0/3',
  '2026-12-01 — 2026-12-07 · 本周 6 小时 · 自报完成 0/3 · 进行中',
  '本周整体验收要求：\n1. 拆解任务并完成最小基线：清洗一份公开数据\n第1周成果：提交可运行的 Notebook，说明缺失值与异常值处理。 附步骤拆解、现状记录与最小可运行/可展示基线。\n\n2. 第1周：检查成果并修正一个主要问题\n依据本周交付物完成检查表，记录实际结果、一个问题及修正证据；未解决项明确标记。',
  '选择一周', '安全与合规性说明', '联系我们'
];
// The composite examples use source strings from the curated catalog.
ContestTranslations.registerContest({id:'cumcm',tags:[],learning_path:[{stage:'基础与工具',action:'清洗一份公开数据',deliverable:'提交可运行的 Notebook，说明缺失值与异常值处理。',resource_id:'bili-python'}],resources:[]},[]);
for(const value of examples){const output=translate(value);assert(!/[\u3400-\u9fff]/.test(output),`${value}\n=> ${output}`);}
for(const name of ['home.html','index.html']){
 const html=fs.readFileSync(`frontend/${name}`,'utf8');
 assert(html.indexOf('english-catalog.js')<html.indexOf('contest-translations.js'));
 assert(html.indexOf('contest-translations.js')<html.indexOf('english-extra.js'));
 assert(html.indexOf('english-extra.js')<html.indexOf('language.js'));
}
console.log('English locale covers growth, recommendations, calendar, reviews, support and script order.');
