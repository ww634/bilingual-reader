// Deterministic Han (Chinese characters) → tone-marked pinyin with proper
// orthographic word spacing.
//
// Two libraries, each doing what it's best at:
//   - pinyin-pro romanizes characters WITH SENTENCE CONTEXT, so polyphones
//     resolve correctly (了 → "le" as an aspect particle, "liǎo" in 了解).
//   - @node-rs/jieba segments the text into WORDS, so we know which syllables
//     to join ("fùqīn", not "fù qīn").
//
// romanizeWithMap() is the core: it romanizes the whole string in context AND
// returns, per source character, the [start,end) span its pinyin occupies in
// the output. That lets the aligner SLICE a chunk's pinyin straight out of the
// pair's pinyin (instead of romanizing the chunk in isolation, which would
// lose polyphone context — e.g. an isolated 了 → "liǎo"). Sliced chunk pinyin
// is therefore always an exact substring of the pair pinyin.

import { Jieba } from "@node-rs/jieba";
import { dict } from "@node-rs/jieba/dict.js";
import { pinyin } from "pinyin-pro";

const jieba = Jieba.withDict(dict);

// The upstream lexicon misses the return verb 递还. Reuse the unambiguous
// reading from 归还 rather than hand-authoring syllables in chapter data.
const returnSyllable = pinyin("归还", { type: "array", toneType: "symbol" })[1];
const rolledSyllable = pinyin("卷起", { type: "array", toneType: "symbol" })[0];
const obligationSyllable = pinyin("非得", { type: "array", toneType: "symbol" })[1];
const complementSyllable = pinyin("得", { type: "array", toneType: "none" })[0];
const leftBehindSyllable = pinyin("丢三落四", { type: "array", toneType: "symbol" })[2];
const growingSyllable = pinyin("生长", { type: "array", toneType: "symbol" })[1];
const carryingBackSyllable = pinyin("背负", { type: "array", toneType: "symbol" })[0];
const completedSyllable = pinyin("看了", { type: "array", toneType: "symbol" })[1];
const startledSyllable = pinyin("怔", { type: "array", multiple: true, toneType: "symbol" })[1];
const loadSyllable = pinyin("负载", { type: "array", toneType: "symbol" })[1];
const coughSyllable = pinyin("咳嗽", { type: "array", toneType: "symbol" })[0];
const towardSyllable = pinyin("冲", { type: "array", multiple: true, toneType: "symbol" })[1];
const plantingSyllable = pinyin("种", { type: "array", multiple: true, toneType: "symbol" })[1];
const tightenSyllable = pinyin("旋", { type: "array", multiple: true, toneType: "symbol" })[1];
const peelingSyllable = pinyin("剥削", { type: "array", toneType: "symbol" })[0];
const spreadSyllable = pinyin("铺开", { type: "array", toneType: "symbol" })[0];
const neutralZiSyllable = pinyin("子", { type: "array", toneType: "none" })[0];
const grippingSyllable = pinyin("夹子", { type: "array", toneType: "symbol" })[0];
const suppressSyllable = pinyin("屏息", { type: "array", toneType: "symbol" })[0];
const napSyllable = pinyin("睡觉", { type: "array", toneType: "symbol" })[1];
const vacateSyllable = pinyin("空缺", { type: "array", toneType: "symbol" })[0];
const nearSyllable = pinyin("挨近", { type: "array", toneType: "symbol" })[0];
const sufferSyllable = pinyin("挨", { type: "array", toneType: "symbol", multiple: true }).find(s => s !== nearSyllable);
const emptySyllable = pinyin("空船", { type: "array", toneType: "symbol" })[0];
// 系 also defaults to the relationship/system sense in explicit tying phrases.
// Select its other dictionary reading; never store authored pinyin in chapters.
const relationSyllable = pinyin("关系", { type: "array", toneType: "symbol" })[1];
const tieSyllable = pinyin("系", { type: "array", toneType: "symbol", multiple: true })
  .find(syllable => syllable !== relationSyllable);
const tyingWords = new Set(["系鞋带", "系扣子", "系紧", "系牢", "系绳"]);
// Anatomical bending and the back of the hand can be misread across a
// segmentation boundary (手 + 背包). Derive the readings from clear words.
const bendSyllable = pinyin("弯曲", { type: "array", toneType: "symbol" })[1];
const backSyllable = pinyin("背面", { type: "array", toneType: "symbol" })[0];
const againSyllable = pinyin("重新", { type: "array", toneType: "symbol" })[0];
const viscousSyllable = pinyin("粘度", { type: "array", toneType: "symbol" })[0];
const stickSyllable = pinyin("粘", { type: "array", toneType: "symbol", multiple: true })
  .find(syllable => syllable !== viscousSyllable);
const extortSyllable = pinyin("勒索", { type: "array", toneType: "symbol" })[0];
const cinchSyllable = pinyin("勒", { type: "array", toneType: "symbol", multiple: true })
  .find(syllable => syllable !== extortSyllable);
const nailSyllable = pinyin("钉子", { type: "array", toneType: "symbol" })[0];
const fastenSyllable = pinyin("钉", { type: "array", toneType: "symbol", multiple: true })
  .find(syllable => syllable !== nailSyllable);
const transmitSyllable = pinyin("传达", { type: "array", toneType: "symbol" })[0];
const negativeHaveSyllable = pinyin("没有", { type: "array", toneType: "symbol" })[0];
const countSyllable = pinyin("倒数", { type: "array", toneType: "symbol" })[1];
const tradeSyllable = pinyin("行业", { type: "array", toneType: "symbol" })[0];
const giveSyllable = pinyin("给你", { type: "array", toneType: "symbol" })[0];
const heavySyllable = pinyin("沉重", { type: "array", toneType: "symbol" })[1];
const carrySyllable = pinyin("担任", { type: "array", toneType: "symbol" })[0];
const swellSyllable = pinyin("胀", { type: "array", toneType: "symbol" })[0];
const fallSyllable = pinyin("跌倒", { type: "array", toneType: "symbol" })[1];
const pourSyllable = pinyin("倒", { type: "array", toneType: "symbol", multiple: true })
  .find(syllable => syllable !== fallSyllable);
const scatterSyllable = pinyin("播撒", { type: "array", toneType: "symbol" })[1];
const aspectSyllable = pinyin("看着", { type: "array", toneType: "symbol" })[1];
const onlySyllable = pinyin("只有", { type: "array", toneType: "symbol" })[0];
const bandageSyllable = pinyin("包扎", { type: "array", toneType: "symbol" })[1];
const claspSyllable = pinyin("夹杂", { type: "array", toneType: "symbol" })[0];

const HAN_CHAR = /[㐀-䶿一-鿿]/;

// Convert full-width Chinese punctuation to ASCII; drop bracket-style quotes.
function normalizeNonHan(s) {
  return s
    .replace(/[，、]/g, ", ")
    .replace(/。/g, ". ")
    .replace(/！/g, "! ")
    .replace(/？/g, "? ")
    .replace(/；/g, "; ")
    .replace(/：/g, ": ")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[《》【】「」（）]/g, " ");
}

/**
 * Romanize a string (Han + Latin + punctuation), returning:
 *   pinyin — the full tone-marked, word-spaced pinyin string
 *   spans  — array indexed by SOURCE code-point; spans[i] = [start,end) of that
 *            character's pinyin within `pinyin` (null if it produced nothing)
 *   srcChars — the source split into code points (so callers can map offsets)
 */
export function romanizeWithMap(text) {
  const srcChars = [...String(text || "")];
  const spans = new Array(srcChars.length).fill(null);
  let out = "";
  const sep = () => { if (out && !out.endsWith(" ")) out += " "; };

  let i = 0;
  while (i < srcChars.length) {
    if (HAN_CHAR.test(srcChars[i])) {
      // Gather the contiguous Han run.
      let j = i;
      while (j < srcChars.length && HAN_CHAR.test(srcChars[j])) j++;
      const run = srcChars.slice(i, j).join("");
      const syllables = pinyin(run, { toneType: "symbol", type: "array", nonZh: "consecutive" });
      // Resolve polyphones where the sentence makes their grammatical role clear.
      for (const m of run.matchAll(/绳不用还$/g)) syllables[m.index + 3] = returnSyllable;
      for (const m of run.matchAll(/卡(?=在窗框里)/g)) {
        syllables[m.index] = pinyin("卡", { type: "array", toneType: "symbol", multiple: true }).find(reading => reading === "qiǎ") ?? syllables[m.index];
      }
      for (const m of run.matchAll(/只(?=瞥见)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/挨得紧/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/看着(?=床上的工牌)/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/只(?=拍进半面)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/只(?=给他看最下面)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/看得清$/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=拿了搬柜子|看照片)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/(?<=你)数(?=你的)/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/照得到/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/倒(?=往后退)/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/(?<=一会儿要)数$/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/看得分明/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=打了四个字)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/听得见|捏得发软/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得(?=装走|我跟着去点)/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/只数箱子/g)) {
        syllables[m.index] = onlySyllable;
        syllables[m.index + 1] = countSyllable;
      }
      for (const m of run.matchAll(/只(?=拍了一截|照这一根)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/得(?=看过才知道|回来开门)/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/细得多/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得(?=把话说清楚)/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/回得还挺快/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/(?:够不|见)着(?=地|$)/g)) {
        syllables[m.index + m[0].length - 1] = pinyin("着火", { type: "array", toneType: "symbol" })[0];
      }
      for (const m of run.matchAll(/倒像是手套/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/只回了三个字/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/只(?=设了一个)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/(?<=冻了)一宿/g)) {
        syllables[m.index + 1] = pinyin("宿", { type: "array", toneType: "symbol", multiple: true }).find(reading => reading === "xiǔ") ?? syllables[m.index + 1];
      }
      for (const m of run.matchAll(/(?<=一排)长(?=管)/g)) syllables[m.index] = pinyin("长短", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/得(?=去下一家|看裂到|当面结|腾出手|试试水|出门)/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/扫得发亮|响得林迟/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得(?=走了|看你说|看什么东西|写申请|签字|给你带话|亲手把环|把屏幕)/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/离得远|笑得咳嗽|黄得发亮|走得快|隔得太近|(?<=才)看得见|看得出|看得比看|住得近|硬得能立|端得更歪|起得来吗/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/(?:拿|隔)着(?=手机|手套)/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/找着了盖子/g)) syllables[m.index + 1] = pinyin("着火", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/勒(?=手)/g)) syllables[m.index] = cinchSyllable;
      for (const m of run.matchAll(/褪(?=下来)/g)) {
        const fadeSyllable = pinyin("褪色", { type: "array", toneType: "symbol" })[0];
        syllables[m.index] = pinyin("褪", { type: "array", toneType: "symbol", multiple: true })
          .find(syllable => syllable !== fadeSyllable) ?? syllables[m.index];
      }
      for (const m of run.matchAll(/只(?=拿环|用普通工人|托一下|拿那个环|用指腹|认得旁边|留在我这儿)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/(?<=把手机)还(?=给)/g)) syllables[m.index] = returnSyllable;
      for (const m of run.matchAll(/数(?=都没数清|清就放|到[二三])/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/咳(?=的也是|完|起来)|(?<=在)咳$/g)) syllables[m.index] = coughSyllable;
      for (const m of run.matchAll(/夹(?=在单子里)/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/找得着/g)) {
        syllables[m.index + 1] = complementSyllable;
        syllables[m.index + 2] = pinyin("着火", { type: "array", toneType: "symbol" })[0];
      }
      for (const m of run.matchAll(/冲(?=楼梯口问)/g)) syllables[m.index] = towardSyllable;
      for (const m of run.matchAll(/卷(?=帘|得很紧)|(?<=往回)卷/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/倒(?=挺合适|挺懂|舍得松手|没拿|留着)/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/挨(?=冻)/g)) syllables[m.index] = sufferSyllable;
      for (const m of run.matchAll(/记得在里面问/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/胆子/g)) syllables[m.index + 1] = neutralZiSyllable;
      for (const m of run.matchAll(/便长到该/g)) syllables[m.index + 1] = growingSyllable;
      // Explicit manner complements and a written line in the stopping exercise.
      for (const m of run.matchAll(/听得更清楚|推得更远/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/整行圈/g)) syllables[m.index + 1] = tradeSyllable;
      for (const m of run.matchAll(/只(?=讲述|瞧木条|认过|讲学到)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/自己得留出/g)) syllables[m.index + 2] = obligationSyllable;
      for (const m of run.matchAll(/挡得住/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=拿第一下)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/数谁多挨/g)) { syllables[m.index] = countSyllable; syllables[m.index + 3] = sufferSyllable; }
      for (const m of run.matchAll(/挨了一下/g)) syllables[m.index] = sufferSyllable;
      for (const m of run.matchAll(/打着(?=么|谁)/g)) syllables[m.index + 1] = pinyin("着火", {type:"array",toneType:"symbol"})[0];
      for (const m of run.matchAll(/就得另看/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/只(?=不想把)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/长了声音/g)) syllables[m.index] = growingSyllable;
      for (const m of run.matchAll(/举得像/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=放到膝前)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/还得重新看/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/只(?=带着空架)/g)) syllables[m.index] = onlySyllable;
      // Supported lifting and a family letter: complements, growing, aspect and straps.
      for (const m of run.matchAll(/攥得太紧/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/长重了/g)) syllables[m.index] = growingSyllable;
      for (const m of run.matchAll(/托着手臂/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/勒肩/g)) syllables[m.index] = cinchSyllable;
      // Close blocking: gripping and result/manner complements are not obligations.
      for (const m of run.matchAll(/被夹住/g)) syllables[m.index + 1] = grippingSyllable;
      for (const m of run.matchAll(/借得硬些|借得更多|笑得将纸/g)) syllables[m.index + 1] = complementSyllable;
      // A repair report: size and manner complements, plus restrictive commission scope.
      for (const m of run.matchAll(/大得多|拎得威风/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=受托看旧伤)/g)) syllables[m.index] = onlySyllable;
      // A short departure from contact uses restriction and an obligation to return.
      for (const m of run.matchAll(/只(?=离裸面一点)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/就得回来收/g)) syllables[m.index + 1] = obligationSyllable;
      // Finding someone uses the achieved-result reading, not the aspect marker.
      for (const m of run.matchAll(/找着米拉时/g)) syllables[m.index + 1] = pinyin("着火", {type:"array",toneType:"symbol"})[0];
      // Workshop conversation: manner complements and explicit restriction.
      for (const m of run.matchAll(/说得重|放得歪/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=画成|讲自己看见)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/还得转肩/g)) syllables[m.index + 1] = obligationSyllable;
      // A repair consultation uses an obligation to wait, not possession.
      for (const m of run.matchAll(/得等人拆开/g)) syllables[m.index] = obligationSyllable;
      // Freight-window dialogue: negated collection, manner and obligation.
      for (const m of run.matchAll(/没收铜片/g)) syllables[m.index] = negativeHaveSyllable;
      for (const m of run.matchAll(/磨得起毛/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/还得交差/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/只(?=在横线旁|留两栏时间)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/也夹进去/g)) syllables[m.index + 1] = grippingSyllable;
      // Yard visit: obligation, showing a space, and restrictive arrival.
      for (const m of run.matchAll(/也得留在/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/看门柱旁/g)) syllables[m.index] = pinyin("看见", {type:"array",toneType:"symbol"})[0];
      for (const m of run.matchAll(/只(?=来坐一会儿)/g)) syllables[m.index] = onlySyllable;
      // Standing practice: coughing, reachability, and restrictive adverbs.
      for (const m of run.matchAll(/咳了一声|会咳的包/g)) syllables[m.index + (m[0].startsWith("会") ? 1 : 0)] = coughSyllable;
      for (const m of run.matchAll(/只(?=认谁|碰空架)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/够不够得到/g)) syllables[m.index + 3] = complementSyllable;
      // Clinic conversation: manner complements, paper clipping and a written line.
      for (const m of run.matchAll(/答得太快/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/夹在画坏/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/最后那行/g)) syllables[m.index + 3] = tradeSyllable;
      // Ordinary retreat demonstration: manner complements and explicit obligation.
      for (const m of run.matchAll(/堵得不许|走得慢|说得太小声|赶得上/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=走早|看木条)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/倒问坏/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/那得学/g)) syllables[m.index + 1] = obligationSyllable;
      // Public sparring retains restrictive speech, hearing and obligation.
      for (const m of run.matchAll(/只(?=用自己平日|隔着外头|认这两处)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/听得脸/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/还得有地方/g)) syllables[m.index + 1] = obligationSyllable;
      // A notice discussion uses restrictive "only", ordinary "still", and slow speech.
      for (const m of run.matchAll(/只(?=看教习|摆一摆|走自己)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/还想问/g)) syllables[m.index] = pinyin("还有", {type:"array",toneType:"symbol"})[0];
      for (const m of run.matchAll(/说得很慢/g)) syllables[m.index + 1] = complementSyllable;
      // A schoolyard outing: restrictive adverbs and complements, not classifiers.
      for (const m of run.matchAll(/只(?=到小腿|来笑)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/说得很认真|站得最稳/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/倒(?=真能)/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/唯一一条/g)) syllables[m.index + 2] = pinyin("一条", {type:"array",toneType:"symbol"})[0];
      // Street conversation: workmanship, voice volume and healing remain distinct.
      for (const m of run.matchAll(/磨得漂亮|答得太响/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=听清后头)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/倒(?=没有|真想)/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/声量/g)) syllables[m.index + 1] = pinyin("音量", {type:"array",toneType:"symbol"})[1];
      for (const m of run.matchAll(/手长好/g)) syllables[m.index + 1] = growingSyllable;
      // Complement markers, explicit "only", and a line of copied writing.
      for (const m of run.matchAll(/慢得连|画得很稳/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只(?=空手再走|收拾)/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/那行抄错/g)) syllables[m.index + 1] = tradeSyllable;
      for (const match of run.matchAll(/手背/g)) syllables[match.index + 1] = backSyllable;
      // Elliptical self-tying question; exclude explicit needle/stabbing objects.
      for (const match of run.matchAll(/自己扎的$/g)) syllables[match.index + 2] = bandageSyllable;
      // Avoid a cross-word 外传 reading when the verb is 传来.
      for (const match of run.matchAll(/传来/g)) syllables[match.index] = transmitSyllable;
      // Explicit adverbial contexts, preserving the animal classifier.
      for (const match of run.matchAll(/只(?=擦出|摇头|让|记得|松松地|搁|看见|说|将|捏住|剩|想|把|等|听见|知道)/g)) syllables[match.index] = onlySyllable;
      // Negative 收回去 is not the confiscation verb 没收.
      for (const match of run.matchAll(/没(?=收回去)/g)) syllables[match.index] = negativeHaveSyllable;
      // Disambiguate body swelling, pouring beans, and the beans that spilled.
      for (const match of run.matchAll(/涨(?=得难受)/g)) syllables[match.index] = swellSyllable;
      for (const match of run.matchAll(/倒(?=豆子|沙)/g)) syllables[match.index] = pourSyllable;
      for (const match of run.matchAll(/撒(?=的豆子)/g)) syllables[match.index] = scatterSyllable;
      for (const match of run.matchAll(/(?:扶|顺)着/g)) syllables[match.index + 1] = aspectSyllable;
      // With an aspect marker and quantity, 担 is the verb for carrying.
      for (const match of run.matchAll(/担(?=了(?:满|一|两))/g)) syllables[match.index] = carrySyllable;
      for (const match of run.matchAll(/布(?:还|仍)?扎着/g)) syllables[match.index + match[0].length - 2] = bandageSyllable;
      for (const match of run.matchAll(/数(?=货|的也是|一遍|了一遍|起)/g)) syllables[match.index] = countSyllable;
      if (run.endsWith("做过这行")) syllables[run.length - 1] = tradeSyllable;
      for (const match of run.matchAll(/给(?=水洇)/g)) syllables[match.index] = giveSyllable;
      for (const match of run.matchAll(/没(?=入单)/g)) syllables[match.index] = negativeHaveSyllable;
      for (const match of run.matchAll(/闭着眼/g)) syllables[match.index + 1] = aspectSyllable;
      for (const match of run.matchAll(/一轻一重/g)) syllables[match.index + 3] = heavySyllable;
      for (const match of run.matchAll(/(?<=把席子|把表|把图|把碗|把册子|草图)还(?=给他)/g)) syllables[match.index] = returnSyllable;
      // Explicit return obligation and rolled-map classifier; preserve 还有 and book volumes.
      for (const m of run.matchAll(/都得一道还/g)) { syllables[m.index + 1] = obligationSyllable; syllables[m.index + 4] = returnSyllable; }
      for (const m of run.matchAll(/一卷图/g)) syllables[m.index + 1] = rolledSyllable;
      for (const m of run.matchAll(/卷好的纸/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/卷着细细|卷得比/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/夹在旧书|夹住萝卜皮/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/纸夹/g)) syllables[m.index + 1] = grippingSyllable;
      for (const m of run.matchAll(/数着日子/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/(?<=他)数过/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/惦记着还$/g)) syllables[m.index + 3] = returnSyllable;
      for (const m of run.matchAll(/勒不勒/g)) { syllables[m.index] = cinchSyllable; syllables[m.index + 2] = cinchSyllable; }
      for (const m of run.matchAll(/重新扎筐/g)) syllables[m.index + 2] = bandageSyllable;
      for (const m of run.matchAll(/倒是他们/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/勒紧包带/g)) syllables[m.index] = cinchSyllable;
      for (const m of run.matchAll(/短矢钉在/g)) syllables[m.index + 2] = fastenSyllable;
      for (const m of run.matchAll(/钉进身后废屋/g)) syllables[m.index] = fastenSyllable;
      for (const m of run.matchAll(/把布扎住/g)) syllables[m.index + 2] = bandageSyllable;
      for (const m of run.matchAll(/会勒住他喉咙/g)) syllables[m.index + 1] = cinchSyllable;
      for (const m of run.matchAll(/移过了断口/g)) syllables[m.index + 2] = completedSyllable;
      for (const m of run.matchAll(/也得剪开/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/是他自己系的/g)) syllables[m.index + 4] = tieSyllable;
      for (const m of run.matchAll(/系得太紧/g)) syllables[m.index] = tieSyllable;
      for (const m of run.matchAll(/右掌的布勒着/g)) syllables[m.index + 4] = cinchSyllable;
      for (const m of run.matchAll(/还没找着/g)) syllables[m.index + 3] = pinyin("着火", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/挡不挡得住/g)) syllables[m.index + 3] = complementSyllable;
      for (const m of run.matchAll(/说得很快|硬得要/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得先找|得抬/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/坐着干的活/g)) syllables[m.index + 2] = pinyin("干活", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/痛快地/g)) syllables[m.index + 2] = complementSyllable;
      for (const m of run.matchAll(/妻子|轮子/g)) syllables[m.index + 1] = neutralZiSyllable;
      for (const m of run.matchAll(/看了看/g)) syllables[m.index + 2] = pinyin("看见", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/只挑|只认看/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/挡得最好/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/数完/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/只去码头|只认名字|只凭自己|只替她/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/赶得回来|对得上|看得很大|画得像/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/都得叫得应/g)) { syllables[m.index + 1] = obligationSyllable; syllables[m.index + 3] = complementSyllable; }
      for (const m of run.matchAll(/得先问/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/倒愿意|倒扣/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/罐子/g)) syllables[m.index + 1] = neutralZiSyllable;
      for (const m of run.matchAll(/钻出/g)) syllables[m.index] = pinyin("钻研", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/日头下同行/g)) syllables[m.index + 4] = pinyin("行走", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/冲塔维/g)) syllables[m.index] = towardSyllable;
      for (const m of run.matchAll(/只多一件|只答应/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/得先把|得一直|得知道|得重查/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/移得不快|答得太早/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/长得很大/g)) { syllables[m.index] = pinyin("长大", { type: "array", toneType: "symbol" })[0]; syllables[m.index + 1] = complementSyllable; }
      for (const m of run.matchAll(/冲人发火/g)) syllables[m.index] = towardSyllable;
      for (const m of run.matchAll(/教这一件/g)) syllables[m.index] = pinyin("教", { type: "array", toneType: "symbol", multiple: true }).find(s => s !== pinyin("教室", { type: "array", toneType: "symbol" })[0]);
      for (const m of run.matchAll(/重查/g)) syllables[m.index] = againSyllable;
      for (const m of run.matchAll(/只在桌上/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/走得再深|悬得那么远|说得像背书|写得慢/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得先停/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/整片夹在里头/g)) syllables[m.index + 2] = grippingSyllable;
      for (const m of run.matchAll(/一着急/g)) syllables[m.index] = pinyin("一天", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/货行/g)) syllables[m.index + 1] = tradeSyllable;
      for (const m of run.matchAll(/只保一段|只带走/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/得跟着/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/带子|垫子/g)) syllables[m.index + 1] = neutralZiSyllable;
      for (const m of run.matchAll(/闷得很/g)) { syllables[m.index] = pinyin("沉闷", { type: "array", toneType: "symbol" })[1]; syllables[m.index + 1] = complementSyllable; }
      for (const m of run.matchAll(/得走开/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/踏得太长|拦得没错|学得很像|拿得动/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/够得着/g)) { syllables[m.index + 1] = complementSyllable; syllables[m.index + 2] = pinyin("着火", { type: "array", toneType: "symbol" })[0]; }
      for (const m of run.matchAll(/倒像因为|倒问他看见|倒有得/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/只看那块|只记下/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/说不出没有/g)) syllables[m.index + 3] = negativeHaveSyllable;
      for (const m of run.matchAll(/袖子/g)) syllables[m.index + 1] = neutralZiSyllable;
      for (const m of run.matchAll(/推得太深|做得好|说得不大合时/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/拆时得/g)) syllables[m.index + 2] = obligationSyllable;
      for (const m of run.matchAll(/只多退|只占了/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/木刨/g)) syllables[m.index + 1] = pinyin("刨", { type: "array", toneType: "symbol", multiple: true }).find(s => s !== pinyin("刨土", { type: "array", toneType: "symbol" })[0]);
      for (const m of run.matchAll(/往里夹/g)) syllables[m.index + 2] = grippingSyllable;
      for (const m of run.matchAll(/将相碰|将门边|将门再推开/g)) syllables[m.index] = pinyin("将要", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/刨木/g)) syllables[m.index] = pinyin("刨", { type: "array", toneType: "symbol", multiple: true }).find(s => s !== pinyin("刨土", { type: "array", toneType: "symbol" })[0]);
      for (const m of run.matchAll(/系了短绳/g)) syllables[m.index] = tieSyllable;
      for (const m of run.matchAll(/法子/g)) syllables[m.index + 1] = neutralZiSyllable;
      for (const m of run.matchAll(/分量/g)) syllables[m.index + 1] = pinyin("量", { type: "array", toneType: "none" })[0];
      for (const m of run.matchAll(/一卷画好的路图/g)) { syllables[m.index] = pinyin("一天", { type: "array", toneType: "symbol" })[0]; syllables[m.index + 1] = rolledSyllable; }
      for (const m of run.matchAll(/卷边/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/只练普通/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/举得像盾|短得宋远|小得挤到/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/空着手/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/感觉还清楚/g)) syllables[m.index + 2] = pinyin("还有", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/倒问他还记不记得/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/数过的日子/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/先重做普通站姿/g)) syllables[m.index + 1] = againSyllable;
      for (const m of run.matchAll(/不由自主地/g)) syllables[m.index + 4] = pinyin("地", { type: "array", toneType: "symbol", multiple: true })[1];
      for (const m of run.matchAll(/握久了/g)) syllables[m.index + 2] = completedSyllable;
      for (const m of run.matchAll(/骡车还了没有/g)) syllables[m.index + 2] = returnSyllable;
      for (const m of run.matchAll(/说还了/g)) syllables[m.index + 1] = returnSyllable;
      for (const m of run.matchAll(/卷好的图/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/被翻得发软/g)) syllables[m.index + 2] = complementSyllable;
      for (const m of run.matchAll(/一沓纸/g)) syllables[m.index + 1] = pinyin("沓", { type: "array", toneType: "symbol", multiple: true })[1];
      for (const m of run.matchAll(/扎短辫|扎紧/g)) syllables[m.index] = bandageSyllable;
      for (const m of run.matchAll(/本能地/g)) syllables[m.index + 2] = pinyin("地", { type: "array", toneType: "symbol", multiple: true })[1];
      for (const m of run.matchAll(/安全得很/g)) syllables[m.index + 2] = complementSyllable;
      for (const m of run.matchAll(/有点冲/g)) syllables[m.index + 2] = towardSyllable;
      for (const m of run.matchAll(/把一把洗好的葱/g)) syllables[m.index + 1] = pinyin("一碗", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/不只半句/g)) syllables[m.index + 1] = onlySyllable;
      for (const m of run.matchAll(/护着手/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/猛地变成/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/挨打/g)) syllables[m.index] = pinyin("挨", { type: "array", toneType: "symbol", multiple: true })[1];
      for (const m of run.matchAll(/互不相让地/g)) syllables[m.index + 4] = complementSyllable;
      for (const m of run.matchAll(/看得了/g)) syllables[m.index + 2] = pinyin("了解", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/教(?=这件事|他站着|吗)|(?<=她说也)教/g)) syllables[m.index] = pinyin("教", { type: "array", toneType: "symbol", multiple: true })[1];
      for (const m of run.matchAll(/数着前车/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/卷好的旧毡|卷过肘/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/没有数它/g)) syllables[m.index + 2] = countSyllable;
      for (const m of run.matchAll(/夹簧/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/背着饭包|背着她的皮袋/g)) syllables[m.index] = carryingBackSyllable;
      for (const m of run.matchAll(/只要里头长的/g)) syllables[m.index + 4] = growingSyllable;
      for (const m of run.matchAll(/要还$/g)) syllables[m.index + 1] = returnSyllable;
      for (const m of run.matchAll(/纸卷/g)) syllables[m.index + 1] = rolledSyllable;
      for (const m of run.matchAll(/得空着船/g)) { syllables[m.index] = obligationSyllable; syllables[m.index + 1] = emptySyllable; }
      for (const m of run.matchAll(/又得听/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/得停|得找别的|得扫|得再去问|得先空掉|得开口去问|得把每个字|得他们自己|得给家里写信|得答应|得认清|得接着看|得送进城里|得有你真能做的事|得翻|得分神|得有人|得请渠务所|得等渠务所|得看去哪儿|得看撑船|得算他的活|得先知道|得画大一点|得自己开口|得问她|得站着|得坐下来谈|得留着|得从脚下|得看他肯不肯|得回去占|得自己带灯|得等回去/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/说得很干脆|说得慢些|说得很随意|问得烦|问得直接|跑得肚子疼|裂得很长|浸得发黑|磨得发亮|暗得像|装得不对|洗得比|辣得他|笑得往后仰|压得很平|写得很重|说得不大妥当|干得很慢|说得很平|小得出奇|写得太宽|吹得乱响|拆得出来|答得干脆|听得出来|笑得刚|笑得把信封|熏得闭了|饿得去吃|响得不肯|吹得轻轻|描得深了些|笑得写不下字|说得有些快|切得歪|卷得比|按得太用力|淡得几乎|小得认不出脸|走得远|醒得比钟|磨得发白|改得好听|让得开些|短得塔维|笑得饭包|紧得发亮|疼得弯了|白得塔维|抖得厉害|牵得她|弯得更少|疼得一张脸|叫得像|伤得重|撑得住|喊得像|晃得真像|牵得紧|擦得发白|练得怎样|练得更快|摔得也更快|练得发软|喝得太快|慢得像怕|写得像三个人|说得漂亮|看得见|放得太重|跑得勤些|沉得不像|退得深|熟得不能再熟|练得好|看得了|咬得太急|说得乱|睡得怎样|坐得越来越直|包得比原先厚|亮得很寻常|举得很高|动得很慢|疼得连话|系得太紧|动得多些|画得几乎|画得太小|绷得发酸|走得比|骂得很响|挂得太低|咬得比|酸得眼角|种得太迟|笑得手|搁得像|抱得那么紧/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/拿着长夹/g)) syllables[m.index + 3] = grippingSyllable;
      for (const m of run.matchAll(/剪子|凳子|板子|步子|册子|匣子|果子|碟子|豆子|镊子|肚子|脑子/g)) syllables[m.index + 1] = neutralZiSyllable;
      for (const m of run.matchAll(/铺着|铺好|铺回去/g)) syllables[m.index] = spreadSyllable;
      for (const m of run.matchAll(/铁夹/g)) syllables[m.index + 1] = grippingSyllable;
      for (const m of run.matchAll(/种得太迟/g)) syllables[m.index] = plantingSyllable;
      for (const m of run.matchAll(/没还的书/g)) syllables[m.index + 1] = returnSyllable;
      for (const m of run.matchAll(/把纸还给他/g)) syllables[m.index + 2] = returnSyllable;
      for (const m of run.matchAll(/倒不是黑|倒没人再睡/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/出了事/g)) syllables[m.index + 1] = completedSyllable;
      for (const m of run.matchAll(/上次数错/g)) syllables[m.index + 2] = countSyllable;
      for (const m of run.matchAll(/数了两颗/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/岔出去的调/g)) syllables[m.index + 4] = pinyin("调子", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/没收到/g)) syllables[m.index] = negativeHaveSyllable;
      for (const m of run.matchAll(/杯子落在那里了/g)) syllables[m.index + 2] = leftBehindSyllable;
      for (const m of run.matchAll(/那行住处/g)) syllables[m.index + 1] = tradeSyllable;
      for (const m of run.matchAll(/只写另行通知|只问一次|只问洛衡|只问纸|只问他昨日|只认到山门|只给一张|只在结尾|只数着日子|只托伊文|只睡了半个|只叫他自己|只肯|只用脚尖|只看两边|只来得及|只在地上|只往前|只点头|只沿绳边|只叫林珂|只从林珂|只会那一边|只这一处|只记一处|只到山门|只问修栏|只问信里|只问|只走步子|只侧了|只问下一回|只往前踏|只认三处|只叫两人|只凭字丑|只给他添|只站着看|只问还有没有|只教他站着|只留下其中|只跟她学|只撑一会儿|只扶木槽|只在匣底|只抬到半截|只背着饭包|只挡在胸前|只够半坐|只会后半段|只从回来的人|只写还没有/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/怔了一下/g)) syllables[m.index] = startledSyllable;
      for (const m of run.matchAll(/轻载/g)) syllables[m.index + 1] = loadSyllable;
      for (const m of run.matchAll(/只看了几眼|只叫他看看/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/轻咳/g)) syllables[m.index + 1] = coughSyllable;
      for (const m of run.matchAll(/分开得|册子合得/g)) syllables[m.index + (m[0].startsWith("分") ? 2 : 3)] = complementSyllable;
      for (const m of run.matchAll(/屏住气/g)) syllables[m.index] = suppressSyllable;
      for (const m of run.matchAll(/贴得|轻得|倒得|烫得/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/不由得/g)) syllables[m.index + 2] = complementSyllable;
      for (const m of run.matchAll(/水倒得/g)) syllables[m.index + 1] = pourSyllable;
      for (const m of run.matchAll(/夹走一片菜/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/屋里弄的/g)) syllables[m.index + 2] = pinyin("弄好", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/只叫人|只预备|只叫他留|只叫他把/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/扣得住|住得好|收得慢/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/也得重新/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/(?<!关)系(?=垫|松)/g)) syllables[m.index] = tieSyllable;
      for (const m of run.matchAll(/带得走|守得住|拿得比/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只须|只走(?=$)|只叫换人|只在布前/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/倒水/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/还得用/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/重画/g)) syllables[m.index] = againSyllable;
      for (const m of run.matchAll(/挪到了/g)) syllables[m.index + 2] = completedSyllable;
      for (const m of run.matchAll(/载着布包/g)) syllables[m.index] = loadSyllable;
      for (const m of run.matchAll(/湿得/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/抱着手臂/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/只挪到/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/只留下(?=一)|只记学生|只看车/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/一只好的/g)) syllables[m.index + 1] = pinyin("一只碗", { type: "array", toneType: "symbol" })[1];
      for (const m of run.matchAll(/抖得|画得好/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/去还维老师/g)) syllables[m.index + 1] = returnSyllable;
      for (const m of run.matchAll(/缝好/g)) syllables[m.index] = pinyin("缝合", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/试着落稳/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/空出的/g)) syllables[m.index] = vacateSyllable;
      for (const m of run.matchAll(/(?<=一行仍|右边|一行还)空着(?!手|船)/g)) syllables[m.index] = vacateSyllable;
      for (const m of run.matchAll(/弯得深|想得比/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/还得先|还得同/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/得先说/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/只在货行/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/米拉还的/g)) syllables[m.index + 2] = returnSyllable;
      for (const m of run.matchAll(/水杯倒过来/g)) syllables[m.index + 2] = pourSyllable;
      for (const m of run.matchAll(/只看(?=$)|只帮手|只吃了/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/空出(?=一条)/g)) syllables[m.index] = vacateSyllable;
      for (const m of run.matchAll(/只在(?=杜嵘)|只接起/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/(?<=叫他)看护手/g)) syllables[m.index] = pinyin("看见", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/打得|留得久/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/(?<!笑)得将|(?<=她说)得看/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/得让另一个知道/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/(?<=当时)只记住|(?<=早课)只拿空|(?<=他)只拿稳|只叫他喝|只照刚才|(?<=仍)只离|(?<=就)只练/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/空着(?=的地方)/g)) syllables[m.index] = vacateSyllable;
      for (const m of run.matchAll(/只练有人|只作边|只觉到|只画了凳子/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/推得重/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/就得拆下来/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/将门拉开/g)) syllables[m.index] = pinyin("将来", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/(?<=别替她)空着/g)) syllables[m.index] = vacateSyllable;
      for (const m of run.matchAll(/只在写价钱|只到这里/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/说得不响|签得慢|说得太快/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得先看看/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/空着问路面/g)) syllables[m.index] = vacateSyllable;
      for (const m of run.matchAll(/册子夹在/g)) syllables[m.index + 2] = grippingSyllable;
      for (const m of run.matchAll(/一怔/g)) syllables[m.index + 1] = startledSyllable;
      for (const m of run.matchAll(/还进柜|还来的护具/g)) syllables[m.index] = returnSyllable;
      for (const m of run.matchAll(/卷好/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/画得大|收得好/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/倒挤在|倒先有/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/只拿空托|只轻贴着|只觉得眼里/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/跟着手/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/重新上载/g)) syllables[m.index + 3] = loadSyllable;
      for (const m of run.matchAll(/数钱|数到第五|数出第七/g)) syllables[m.index] = countSyllable;
      for (const m of run.matchAll(/将门支住|将门口让开/g)) syllables[m.index] = pinyin("将来", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/只送干的/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/没收另外/g)) syllables[m.index] = negativeHaveSyllable;
      for (const m of run.matchAll(/(?<=两只手忽然)长好/g)) syllables[m.index] = growingSyllable;
      for (const m of run.matchAll(/说得明白|画得不好/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/倒没钝/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/得跟上/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/(?<=塔维说)得看/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/只慢慢贴来|只叫他将|只在页角/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/不再上载/g)) syllables[m.index + 3] = loadSyllable;
      for (const m of run.matchAll(/说不说得清/g)) syllables[m.index + 3] = complementSyllable;
      for (const m of run.matchAll(/还够一声/g)) syllables[m.index] = returnSyllable;
      for (const m of run.matchAll(/只停了一辆|只赶得及|只抬手指|只找回一件|只看湿不湿/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/倒不用先猜/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/骂得好|近得多/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/划痕/g)) syllables[m.index] = pinyin("划船", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/装得太靠里|说得有些硬/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/习惯性地/g)) syllables[m.index + 3] = complementSyllable;
      for (const m of run.matchAll(/只换木头/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/得留一回/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/拆了重装/g)) syllables[m.index + 2] = againSyllable;
      for (const m of run.matchAll(/散线/g)) syllables[m.index] = pinyin("零散", { type: "array", toneType: "symbol" })[1];
      for (const m of run.matchAll(/那点留空/g)) syllables[m.index + 3] = vacateSyllable;
      for (const m of run.matchAll(/倒低头|倒轮到/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/没落稳/g)) syllables[m.index] = negativeHaveSyllable;
      for (const m of run.matchAll(/看得清清楚楚|走得很神气/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只查回手|只试这一件|只记这一回/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/得在/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/松量/g)) syllables[m.index + 1] = pinyin("数量", { type: "array", toneType: "symbol" })[1];
      for (const m of run.matchAll(/头一刻/g)) syllables[m.index] = pinyin("头部", { type: "array", toneType: "symbol" })[0];
      // Board-game narration: result complements and score/carrying senses.
      for (const m of run.matchAll(/立得|差得|画得太|多得像|皱得/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得意地/g)) syllables[m.index + 2] = complementSyllable;
      for (const m of run.matchAll(/只数了近路|只画了半边/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/找着另一张/g)) syllables[m.index + 1] = pinyin("着火", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/背着驮架/g)) syllables[m.index] = carryingBackSyllable;
      for (const m of run.matchAll(/换成分数/g)) syllables[m.index + 2] = pinyin("得分", { type: "array", toneType: "symbol" })[1];
      for (const m of run.matchAll(/饭后的觉/g)) syllables[m.index + 3] = napSyllable;
      // These result phrases mean vacating space / taking a hit, not sky or proximity.
      for (const m of run.matchAll(/空出来|空处|(?<=好好地|人手仍|空处仍)空着/g)) syllables[m.index] = vacateSyllable;
      for (const m of run.matchAll(/没挨上/g)) syllables[m.index + 1] = sufferSyllable;
      for (const m of run.matchAll(/只准走|只扫到|只解释|只会当|只到河岔|只做这一件|只拿木头/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/只看一眼/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/冲孩子吵/g)) syllables[m.index] = towardSyllable;
      for (const m of run.matchAll(/倒像她不讲理|倒像只是|倒把塔维|倒让他不知|倒记得很清楚|倒一点不嫌累|倒没有谁/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/守着力/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/夹口|夹进纸缝|夹固/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/旋紧/g)) syllables[m.index] = tightenSyllable;
      for (const m of run.matchAll(/剥落/g)) syllables[m.index] = peelingSyllable;
      for (const m of run.matchAll(/路仍夹在/g)) syllables[m.index + 2] = grippingSyllable;
      for (const m of run.matchAll(/只付了|只换这块板|只换板子|只差最后|只咬/g)) syllables[m.index] = onlySyllable;
      // Spoken grammar in workshop plans, kept separate from lexical 得/教 readings.
      for (const m of run.matchAll(/只叫他指|只传了/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/去教别人/g)) syllables[m.index + 1] = pinyin("教", { type: "array", toneType: "symbol", multiple: true })[1];
      for (const m of run.matchAll(/看不看得懂/g)) syllables[m.index + 3] = complementSyllable;
      for (const m of run.matchAll(/看得怎样|笑得筷子/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/还得再听/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/替他数/g)) syllables[m.index + 2] = countSyllable;
      for (const m of run.matchAll(/只先碰到|只升到|只写下|只走给/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/抬得太慢/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/握得太紧/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得算你/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/只替凳子/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/冲着宋远/g)) syllables[m.index] = towardSyllable;
      // Ledger and sewing contexts: distinguish repetition, watching and stitches.
      for (const m of run.matchAll(/重抄|重收/g)) syllables[m.index] = againSyllable;
      for (const m of run.matchAll(/写得很窄|说得快了些|查得这样细|凑得|细得像/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/倒将自己|倒叫他安静/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/只给自己/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/看缆/g)) syllables[m.index] = pinyin("看守", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/也得领钱|还得能/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/缝死|缝到/g)) syllables[m.index] = pinyin("缝纫", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/留得够|听得见/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/得从腕侧/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/长一只脖子/g)) syllables[m.index] = growingSyllable;
      for (const m of run.matchAll(/只垫在|只在掌心|只留这么|只离开|只留在半空/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/卷角/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/只贴住|只走到那处/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/倒把那截/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/勒得发白|说得很短|吹得难听/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/一调烦/g)) syllables[m.index + 1] = pinyin("曲调", { type: "array", toneType: "symbol" })[1];
      for (const m of run.matchAll(/还回去/g)) syllables[m.index] = returnSyllable;
      for (const m of run.matchAll(/夹到右臂/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/系一条红布/g)) syllables[m.index] = tieSyllable;
      for (const m of run.matchAll(/还得等他/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/只用空木托|只转了一点/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/夹住木条|(?<=被他)夹住/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/反倒歪/g)) syllables[m.index + 1] = pourSyllable;
      for (const m of run.matchAll(/转得顺/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/那倒省得/g)) syllables[m.index + 1] = pourSyllable;
      for (const m of run.matchAll(/还得拿|也得照纸/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/夹在同一块/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/才系|没系的/g)) syllables[m.index + 1] = tieSyllable;
      for (const m of run.matchAll(/卷在袋旁/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/新缝过/g)) syllables[m.index + 1] = pinyin("缝纫", { type: "array", toneType: "symbol" })[0];
      for (const m of run.matchAll(/散绳/g)) syllables[m.index] = pinyin("零散", { type: "array", toneType: "symbol" })[1];
      for (const m of run.matchAll(/放得很直|转得很小|走得顺|答得快了些|说得像什么/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/卷过膝头/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/只听那句|只弯到|只做不疼|只留给受伤|只低头去拣/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/木托多重/g)) syllables[m.index + 3] = heavySyllable;
      for (const m of run.matchAll(/将纸还回/g)) syllables[m.index + 2] = returnSyllable;
      for (const m of run.matchAll(/只到木边|只叫他走到|只握了/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/抓得太实|想得更明白|看得眼酸|等得久/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/重走时/g)) syllables[m.index] = againSyllable;
      for (const m of run.matchAll(/倒比方才/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/都得照着|还得借/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/只在那|只在这里/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/得按他们/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/重核/g)) syllables[m.index] = againSyllable;
      for (const m of run.matchAll(/斜得很醒目|学得又快/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/卷屑/g)) syllables[m.index] = rolledSyllable;
      for (const m of run.matchAll(/将鞋倒过来/g)) syllables[m.index + 2] = pourSyllable;
      for (const m of run.matchAll(/将木头还回/g)) syllables[m.index + 3] = returnSyllable;
      for (const m of run.matchAll(/只带小包/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/只念纸上|只叫塔维|只晃了|只帮她|只重做|只瞥到/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/重做一只框|只重做/g)) syllables[m.index + (m[0].startsWith('只') ? 1 : 0)] = againSyllable;
      for (const m of run.matchAll(/记不记得/g)) syllables[m.index + 3] = complementSyllable;
      for (const m of run.matchAll(/说得有点|拨得顺/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/短短地/g)) syllables[m.index + 2] = complementSyllable;
      for (const m of run.matchAll(/微小调节/g)) syllables[m.index + 2] = pinyin('调节', {type:'array',toneType:'symbol'})[0];
      for (const m of run.matchAll(/倒是真的/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/布卷/g)) syllables[m.index + 1] = rolledSyllable;
      for (const m of run.matchAll(/那一行旁|半行仓粮|抄偏的那行/g)) syllables[m.index + m[0].indexOf('行')] = tradeSyllable;

      for (const m of run.matchAll(/红布还给|刚还回来的绳/g)) syllables[m.index + (m[0].startsWith('红布') ? 2 : 1)] = returnSyllable;
      for (const m of run.matchAll(/抱得太松|饿得很|挨得很近/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/又卷过/g)) syllables[m.index + 1] = rolledSyllable;
      for (const m of run.matchAll(/袖口卷得/g)) { syllables[m.index + 2] = rolledSyllable; syllables[m.index + 3] = complementSyllable; }
      for (const m of run.matchAll(/只抬了抬|只在缓水里|只靠一根管/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/新钻的孔/g)) syllables[m.index + 1] = pinyin('钻孔', {type:'array',toneType:'symbol'})[0];
      for (const m of run.matchAll(/还得让人/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/钱没收着/g)) syllables[m.index + 1] = negativeHaveSyllable;
      for (const m of run.matchAll(/水倒了/g)) syllables[m.index + 1] = pourSyllable;
      for (const m of run.matchAll(/找不找得到/g)) syllables[m.index + 3] = complementSyllable;
      for (const m of run.matchAll(/要同行的人/g)) syllables[m.index + 2] = pinyin('行走', {type:'array',toneType:'symbol'})[0];
      for (const m of run.matchAll(/难听的调/g)) syllables[m.index + 3] = pinyin('曲调', {type:'array',toneType:'symbol'})[1];
      for (const m of run.matchAll(/想看守的人/g)) syllables[m.index + 1] = pinyin('看见', {type:'array',toneType:'symbol'})[0];
      for (const m of run.matchAll(/只认腰侧|只带了一壶/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/得另说/g)) syllables[m.index] = obligationSyllable;
      for (const m of run.matchAll(/只拿一张|只记今天/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/布包夹在|先夹走/g)) syllables[m.index + (m[0].startsWith('布包') ? 2 : 1)] = grippingSyllable;
      for (const m of run.matchAll(/还给他要不要|晚上还给他/g)) syllables[m.index + (m[0].startsWith('晚上') ? 2 : 0)] = returnSyllable;
      for (const m of run.matchAll(/拓样/g)) syllables[m.index] = pinyin('拓本', {type:'array',toneType:'symbol'})[0];
      for (const m of run.matchAll(/倒想先缩/g)) syllables[m.index] = pourSyllable;
      for (const m of run.matchAll(/写得漂亮/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/只交一张|只交写得/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/把图夹好/g)) syllables[m.index + 2] = grippingSyllable;
      for (const m of run.matchAll(/画着手/g)) syllables[m.index + 1] = aspectSyllable;
      for (const m of run.matchAll(/夹在桌旁/g)) syllables[m.index] = grippingSyllable;
      for (const m of run.matchAll(/只在桌边|只试这一线|只觉得右边/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/抓得越紧|压得很清楚/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/同起初一样/g)) syllables[m.index + 3] = pinyin('一旦', {type:'array',toneType:'symbol'})[0];
      for (const m of run.matchAll(/要重量/g)) { syllables[m.index + 1] = againSyllable; syllables[m.index + 2] = pinyin('测量', {type:'array',toneType:'symbol'})[1]; }
      for (const m of run.matchAll(/按着不还/g)) syllables[m.index + 3] = returnSyllable;
      for (const m of run.matchAll(/松得太早/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/话倒把/g)) syllables[m.index + 1] = pourSyllable;
      for (const m of run.matchAll(/不只在提/g)) syllables[m.index + 1] = onlySyllable;
      for (const m of run.matchAll(/还得听/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/只同宋远/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/起得比|答得慢|退得少/g)) syllables[m.index + 1] = complementSyllable;
      for (const m of run.matchAll(/腋下一夹/g)) syllables[m.index + 3] = grippingSyllable;
      for (const m of run.matchAll(/只一小段|只碰布|只替自己|只为了/g)) syllables[m.index] = onlySyllable;
      for (const m of run.matchAll(/还得去取/g)) syllables[m.index + 1] = obligationSyllable;
      for (const m of run.matchAll(/倒肯/g)) syllables[m.index] = pourSyllable;
      const words = jieba.cut(run);
      let ci = 0;          // char index within the run
      let firstWord = true;
      for (const w of words) {
        const wlen = [...w].length;
        if (w === "曲" && run[ci + 1] === "指") syllables[ci] = bendSyllable;
        if (w === "重" && run[ci + 1] === "捆") syllables[ci] = againSyllable;
        if (w === "粘住") syllables[ci] = stickSyllable;
        // A verb before 回, not the nail noun in 铁钉回收/钉子回收.
        if (w === "钉" && run[ci + 1] === "回") syllables[ci] = fastenSyllable;
        if (w === "夹着" || (w === "夹" && run[ci + 1] === "着")) syllables[ci] = claspSyllable;
        // Explicit tightening contexts, without changing 勒索/勒马 readings.
        if ((w === "勒" && run[ci - 1] === "再") ||
            (w === "勒住" && /[线绳带]/.test(run[ci - 1] || ""))) {
          syllables[ci] = cinchSyllable;
        }
        // Respect the segment boundary: 传递还需… contains 传递 + 还, not 递还.
        if (w === "递还" || (w === "递" && srcChars[i + ci + 1] === "还")) {
          syllables[ci + 1] = returnSyllable;
        }
        if (tyingWords.has(w) || (w === "系" && /^(腰|鞋|扣|绳|紧|牢|好|上|住|在|着)/.test(run.slice(ci + 1)))) {
          syllables[ci] = tieSyllable;
        }
        if (!firstWord) sep();           // space between words
        else { sep(); }                  // and space before the run if needed
        firstWord = false;
        for (let k = 0; k < wlen; k++) {
          const start = out.length;
          out += syllables[ci] ?? "";
          spans[i + ci] = [start, out.length];
          ci++;
        }
      }
      i = j;
    } else {
      // Non-Han run: normalize, emit as one unit.
      let j = i;
      while (j < srcChars.length && !HAN_CHAR.test(srcChars[j])) j++;
      const run = srcChars.slice(i, j).join("");
      const norm = normalizeNonHan(run).replace(/\s+/g, " ").trim();
      if (norm) {
        sep();
        const start = out.length;
        out += norm;
        const end = out.length;
        for (let k = i; k < j; k++) spans[k] = [start, end];
      }
      i = j;
    }
  }
  return { pinyin: out, spans, srcChars };
}

/** Plain romanization (no map). Identical output to romanizeWithMap().pinyin. */
export function romanize(text) {
  return romanizeWithMap(text).pinyin;
}

/**
 * Given a pair's Hanzi and the result of romanizeWithMap(pairHanzi), return the
 * context-correct pinyin for a chunk (a Hanzi substring of the pair) by slicing
 * the pair's pinyin. Falls back to isolated romanization if the chunk can't be
 * located (e.g. duplicate handling edge cases).
 */
export function chunkPinyinFromPair(pairHanzi, chunkHanzi, map) {
  const chunk = (chunkHanzi || "").trim();
  if (!chunk) return "";
  const utf16Idx = pairHanzi.indexOf(chunk);
  if (utf16Idx === -1) return romanize(chunk);
  const cpStart = [...pairHanzi.slice(0, utf16Idx)].length;
  const cpLen = [...chunk].length;
  const startSpan = map.spans[cpStart];
  const endSpan = map.spans[cpStart + cpLen - 1];
  if (!startSpan || !endSpan) return romanize(chunk);
  return map.pinyin.slice(startSpan[0], endSpan[1]).trim();
}

/** True if the string contains any Han character (for validation/guards). */
export function hasHan(text) {
  return HAN_CHAR.test(String(text || ""));
}

/**
 * Segment a string into words using the SHARED jieba instance (same dictionary
 * romanization uses). Exposed so the frequency module can band words without
 * loading a second 5 MB copy of the dict.
 */
export function segment(text) {
  return jieba.cut(String(text || ""));
}
