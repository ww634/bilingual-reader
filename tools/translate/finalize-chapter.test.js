import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { finalizeDraft, finalizeChapter } from './finalize-chapter.js';
import { romanizeWithMap } from './lib/romanize.js';

const draft = () => ({title:{english:'A Test',hanzi:'试音'},pairs:[{english:'I have understood.',hanzi:'我了解了。',alignment:[{english:'I',hanzi:'我',category:'function_word',is_idiom:false},{english:'understood',hanzi:'了解',category:'verb',is_idiom:false},{english:'have',hanzi:'了',category:'particle',is_idiom:false}]}]});

test('repeated character uses its actual contextual occurrence; input stays untouched', () => {
 const d=draft(), before=structuredClone(d), r=finalizeDraft(d), map=romanizeWithMap(d.pairs[0].hanzi);
 const [a,b]=map.spans[3];
 assert.equal(r.pairs[0].alignment[2].target,map.pinyin.slice(a,b));
 assert.deepEqual(d,before);
 assert.ok(r.pairs.every(p=>! /\p{Script=Han}/u.test(p.target)));
 assert.ok(r.pairs[0].alignment.every(c=>Object.hasOwn(c,'frequency_band')));
});

test('invalid drafts are rejected before persistence', () => {
 const cases=[
 d=>d.title.target='forbidden',
 d=>d.pairs[0].alignment[0].frequency_band='forbidden',
 d=>d.pairs[0].english='',
 d=>d.pairs[0].alignment[0].hanzi='外',
 d=>d.pairs[0].alignment.reverse(),
 d=>d.pairs[0].alignment.splice(0,1),
 d=>d.pairs[0].alignment[0].english='absent',
 d=>d.pairs[0].alignment[0].category='grammar',
 d=>d.pairs[0].alignment[0].is_idiom='false',
 d=>d.pairs[0].alignment=[],
 ];
 for(const mutate of cases){const d=draft();mutate(d);assert.throws(()=>finalizeDraft(d));}
});

test('idioms and proper nouns have null frequency bands',()=>{
 const d={title:{english:'Test',hanzi:'试音'},pairs:[{english:'Zhao finds her proper place.',hanzi:'许照各得其所。',alignment:[{english:'Zhao',hanzi:'许照',category:'proper_noun',is_idiom:false},{english:'finds her proper place',hanzi:'各得其所',category:'idiom',is_idiom:true}]}]};
 assert.deepEqual(finalizeDraft(d).pairs[0].alignment.map(c=>c.frequency_band),[null,null]);
});

test('publication preserves catalog, enforces checkpoint, refuses overwrite, and serializes writers',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'author-finalize-test-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const dir=path.join(root,'content/books/test-book'); await fs.mkdir(path.join(dir,'_drafts'),{recursive:true});
 const put=(p,o)=>fs.writeFile(p,JSON.stringify(o));
 const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
 const original={version:2,books:[{id:'untouched',version:8,title:{english:'Old'},chapters:[]}]};
 const libraryPath=path.join(root,'content/library.json'); await put(libraryPath,original);
 await put(path.join(dir,'_series.json'),{title:{english:'Test Book',hanzi:'试音'},synopsis:'A blurb.',genres:['mystery']});
 const statePath=path.join(dir,'_state.json'); await put(statePath,{chapters_written:0});
 const draftPath=path.join(dir,'_drafts/ch-1.draft.json'); await put(draftPath,draft());
 const args={root,bookId:'test-book',chapter:1,draftPath};
 await assert.rejects(finalizeChapter({...args,chapter:2}),/checkpoint|chapters_written/);
 await fs.writeFile(path.join(dir,'_drafts/ch-1.prose.txt'),'Different prose');
 await assert.rejects(finalizeChapter(args),/reproduce/);
 assert.deepEqual(await read(libraryPath),original);
 await fs.writeFile(path.join(dir,'_drafts/ch-1.prose.txt'),'我了解了。');
 const out=await finalizeChapter(args), bytes=await fs.readFile(out.output,'utf8');
 assert.deepEqual(Object.keys(JSON.parse(bytes)).sort(),['id','book_id','language','version','title','pairs','meta'].sort());
 let lib=await read(libraryPath); assert.deepEqual(lib.books[0],original.books[0]);
 assert.equal(lib.books[1].chapters[0].url,'books/test-book/ch-1.json');
 assert.equal(lib.books[1].author,'AI generated');
 assert.equal((await read(statePath)).chapters_written,0);
 assert.match(await fs.readFile(path.join(dir,'cover.svg'),'utf8'),/<svg/);
 await assert.rejects(finalizeChapter(args),/already exists/);
 assert.equal(await fs.readFile(out.output,'utf8'),bytes);
 await assert.rejects(finalizeChapter({...args,chapter:2}),/chapters_written/);
 await put(statePath,{chapters_written:1});
 await fs.writeFile(path.join(dir,'cover.svg'),'<svg>custom</svg>');
 await finalizeChapter({...args,chapter:2});
 lib=await read(libraryPath); assert.deepEqual(lib.books[1].chapters.map(c=>c.id),['ch-1','ch-2']);
 assert.equal(lib.books[1].chapters[0].version,1);
 assert.equal(await fs.readFile(path.join(dir,'cover.svg'),'utf8'),'<svg>custom</svg>');
 await put(statePath,{chapters_written:2});
 lib.books[1].cover='books/test-book/cover.jpg';
 lib.books[1].version=2;
 await put(libraryPath,lib);
 await fs.writeFile(path.join(dir,'cover.jpg'),'custom artwork');
 await fs.unlink(path.join(dir,'cover.svg'));
 await finalizeChapter({...args,chapter:3});
 lib=await read(libraryPath);
 assert.equal(lib.books[1].cover,'books/test-book/cover.jpg');
 assert.equal(lib.books[1].version,2);
 assert.equal(await fs.readFile(path.join(dir,'cover.jpg'),'utf8'),'custom artwork');
 await assert.rejects(fs.stat(path.join(dir,'cover.svg')),{code:'ENOENT'});
 const lock=path.join(root,'content/.author-finalize.lock'); await fs.writeFile(lock,'active');
 await assert.rejects(finalizeChapter({...args,chapter:4}),{code:'EEXIST'});
 assert.equal(await fs.readFile(lock,'utf8'),'active');
});

test('context distinguishes returning, counting, and the common alternate readings', () => {
 const syllables = (text, char) => {
  const { pinyin, srcChars, spans } = romanizeWithMap(text);
  return srcChars.flatMap((c, i) => c === char ? [pinyin.slice(...spans[i])] : []);
 };
 assert.deepEqual(syllables('简老师把表还给他', '还'), ['huán']);
 assert.deepEqual(syllables('她还给他添了饭', '还'), ['hái']);
 assert.deepEqual(syllables('伸手替他数了一遍', '数'), ['shǔ']);
 assert.deepEqual(syllables('这个数不对', '数'), ['shù']);
});

test('return obligation and a rolled map retain contextual readings', () => {
 const readings = (text, char) => { const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]); };
 assert.deepEqual(readings('完没完都得一道还', '得'), ['děi']);
 assert.deepEqual(readings('完没完都得一道还', '还'), ['huán']);
 assert.deepEqual(readings('将一卷图往前推', '卷'), ['juǎn']);
 assert.deepEqual(readings('纸上还有记号', '还'), ['hái']);
 assert.deepEqual(readings('读完一卷书', '卷'), ['juàn']);
 assert.deepEqual(readings('得空着船撑回来', '得'), ['děi']);
 assert.deepEqual(readings('得空着船撑回来', '空'), ['kōng']);
 assert.deepEqual(readings('我又得听他说', '得'), ['děi']);
 assert.deepEqual(readings('你只付了单程的钱', '只'), ['zhǐ']);
 assert.deepEqual(readings('把纸卷装稳', '卷'), ['juǎn']);
 assert.deepEqual(readings('他得空来坐坐', '得'), ['dé']);
 assert.deepEqual(readings('她说得很干脆', '得'), ['de']);
 assert.deepEqual(readings('嫌她问得烦', '得'), ['de']);
 assert.deepEqual(readings('抱得那么紧', '得'), ['de']);
 assert.deepEqual(readings('得有你真能做的事', '得'), ['děi']);
 assert.deepEqual(readings('妇人拿着长夹', '夹'), ['jiā']);
 assert.deepEqual(readings('取得成绩', '得'), ['dé']);
});


test('workshop and route contexts distinguish modal, particle and tool readings', () => {
 const readings = (text, char) => {const m = romanizeWithMap(text); return m.srcChars.flatMap((c,i) => c === char ? [m.pinyin.slice(...m.spans[i])] : []);};
 for (const text of ['说得慢些', '说得很随意', '问得直接', '装得不对', '洗得比从前黑', '辣得他吸气', '笑得往后仰', '跑得肚子疼', '裂得很长', '浸得发黑', '磨得发亮', '暗得像旧血']) assert.deepEqual(readings(text, '得'), ['de'], text);
 for (const text of ['得翻', '她得分神听', '又得有人来问']) assert.deepEqual(readings(text, '得'), ['děi'], text);
 for (const text of ['剪子', '凳子', '板子', '步子']) assert.deepEqual(readings(text, '子'), ['zi'], text);
 for (const text of ['铁夹', '夹口', '路仍夹在两墙之间']) assert.deepEqual(readings(text, '夹'), ['jiā'], text);
 assert.deepEqual(readings('旋紧螺杆', '旋'), ['xuàn']);
 assert.deepEqual(readings('红漆剥落', '剥'), ['bō']);
 assert.deepEqual(readings('她把图还给他', '还'), ['huán']);
 assert.deepEqual(readings('把纸铺好', '铺'), ['pū']);
 assert.deepEqual(readings('石板还铺着', '铺'), ['pū']);
 assert.deepEqual(readings('他得空来坐坐', '得'), ['dé']);
 assert.deepEqual(readings('取得成绩', '得'), ['dé']);
});


test('canal records and classroom readings keep lexical context', () => {
 const r = (text, char) => { const m=romanizeWithMap(text); return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]); };
 for (const text of ['种得太迟','笑得手一歪','搁得像垃圾','走得比来时慢','骂得很响','挂得太低','咬得比谁都快','酸得眼角一缩','画得几乎一样','画得太小','绷得发酸','动得多些']) assert.deepEqual(r(text,'得'),['de'],text);
 for (const text of ['得请渠务所来','得等渠务所','得看去哪儿','得看撑船的人','得算他的活','得先知道','得画大一点']) assert.deepEqual(r(text,'得'),['děi'],text);
 assert.deepEqual(r('芥菜种得太迟','种'),['zhòng']);
 assert.deepEqual(r('这包菜种','种'),['zhǒng']);
 assert.deepEqual(r('她把纸还给他','还'),['huán']);
 assert.deepEqual(r('没还的书','还'),['huán']);
 assert.deepEqual(r('书还在这里','还'),['hái']);
 assert.deepEqual(r('冲孩子吵','冲'),['chòng']);
 assert.deepEqual(r('冲洗菜叶','冲'),['chōng']);
 for (const text of ['倒像她不讲理','倒不是黑','倒没人再睡','倒把塔维看愣']) assert.deepEqual(r(text,'倒'),['dào'],text);
 assert.deepEqual(r('跌倒','倒'),['dǎo']);
 assert.deepEqual(r('轻咳一声','咳'),['ké']);
 assert.deepEqual(r('夹固','夹'),['jiā']);
 assert.deepEqual(r('夹进纸缝','夹'),['jiā']);
 assert.deepEqual(r('守着力','着'),['zhe']);
 for (const text of ['册子','匣子','果子']) assert.deepEqual(r(text,'子'),['zi'],text);
 for (const text of ['只换板子','只咬一口','只看一眼','只看了几眼','只叫他看看']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 assert.deepEqual(r('轻载下','载'),['zài']);
 assert.deepEqual(r('记载','载'),['zǎi']);
});


test('letters and shared-room contexts preserve grammatical readings', () => {
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['吹得乱响','拆得出来','答得干脆','听得出来','笑得刚按住','响得不肯讲道理','说得很平','小得出奇','写得太宽','压得很平','写得很重','说得不大妥当','干得很慢']) assert.deepEqual(r(text,'得'),['de'],text);
 for(const text of ['还得自己开口','这得问她','还得站着等']) assert.deepEqual(r(text,'得'),['děi'],text);
 assert.deepEqual(r('怔了一下','怔'),['zhèng']);
 assert.deepEqual(r('出了事','了'),['le']);
 assert.deepEqual(r('上次数错了','数'),['shǔ']);
 assert.deepEqual(r('次数很多','数'),['shù']);
 assert.deepEqual(r('他没收到信','没'),['méi']);
 assert.deepEqual(r('没收财物','没'),['mò']);
 assert.deepEqual(r('碟子和豆子镊子肚子脑子','子'),['zi','zi','zi','zi','zi']);
 for(const text of ['只差最后一点','只写另行通知','只问一次','只问洛衡','只写还没有']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 for(const text of ['倒让他不知','倒记得很清楚','倒一点不嫌累']) assert.deepEqual(r(text,'倒'),['dào'],text);
});


test('courtyard songs distinguish melody, counting and returning a bowl', () => {
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['熏得闭了一只眼','饿得去吃纸']) assert.deepEqual(r(text,'得'),['de'],text);
 assert.deepEqual(r('得坐下来谈','得'),['děi']);
 for(const text of ['只托伊文带话','只会后半段','只从回来的人嘴里']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 assert.deepEqual(r('那条岔出去的调','调'),['diào']);
 assert.deepEqual(r('调节水流','调'),['tiáo']);
 assert.deepEqual(r('数了两颗','数'),['shǔ']);
 assert.deepEqual(r('倒没有谁','倒'),['dào']);
 assert.deepEqual(r('把碗还给他','还'),['huán']);
 assert.deepEqual(r('碗还在桌上','还'),['hái']);
});


test('map lending and modal contexts retain their contextual readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('卷好的纸','卷'),['juǎn']);
 assert.deepEqual(r('不过要还','还'),['huán']);
 for(const text of ['这张我得留着','还得从脚下重新看']) assert.deepEqual(r(text,'得'),['děi'],text);
 assert.deepEqual(r('吹得轻轻碰墙','得'),['de']);
 assert.deepEqual(r('只肯给我看好看的','只'),['zhǐ']);
 assert.deepEqual(r('要还有问题就问','还'),['hái']);
});


test('meeting records keep line, return and left-behind readings distinct',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('那行住处保留','行'),['háng']);
 assert.deepEqual(r('把候车棚草图还给他','还'),['huán']);
 assert.deepEqual(r('只问纸够不够','只'),['zhǐ']);
 assert.deepEqual(r('笑得把信封也抖了一下','得'),['de']);
 assert.deepEqual(r('谁把杯子落在那里了','落'),['là']);
 assert.deepEqual(r('落在地上','落'),['luò']);
});


test('packing and woodwork contexts keep action and particle readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['描得深了些','笑得写不下字','说得有些快','切得歪','卷得比家信整齐','按得太用力']) assert.deepEqual(r(text,'得'),['de'],text);
 assert.deepEqual(r('那得看他肯不肯','得'),['děi']);
 for(const text of ['别只给一张','只在结尾','只数着日子']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 for(const text of ['卷着细细的亮屑','卷得比家信整齐']) assert.deepEqual(r(text,'卷'),['juǎn'],text);
 for(const text of ['夹在旧书里','纸夹','夹住萝卜皮']) assert.deepEqual(r(text,'夹'),['jiā'],text);
 assert.deepEqual(r('数着日子','数'),['shǔ']);
});


test('road departure contexts preserve strap, return and grammatical readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['醒得比钟早','淡得几乎分不清','小得认不出脸','走得远']) assert.deepEqual(r(text,'得'),['de'],text);
 assert.deepEqual(r('还得回去占脸盆','得'),['děi']);
 for(const text of ['只睡了半个脑袋','只叫他自己试试']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 assert.deepEqual(r('他数过','数'),['shǔ']);
 assert.deepEqual(r('代数过程','数'),['shù']);
 assert.deepEqual(r('惦记着还','还'),['huán']);
 assert.deepEqual(r('肩带勒不勒','勒'),['lēi','lēi']);
 assert.deepEqual(r('重新扎筐','扎'),['zā']);
 assert.deepEqual(r('拿针扎筐底','扎'),['zhā']);
 assert.deepEqual(r('倒是他们','倒'),['dào']);
});


test('wayside conversations preserve growth and grammatical readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['磨得发白','改得好听']) assert.deepEqual(r(text,'得'),['de'],text);
 for(const text of ['还得自己带灯','这个得等回去']) assert.deepEqual(r(text,'得'),['děi'],text);
 for(const text of ['只肯修山门往上的','只问他昨日','只认到山门']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 assert.deepEqual(r('只要里头长的','长'),['zhǎng']);
 assert.deepEqual(r('长短不同','长'),['cháng']);
 assert.deepEqual(r('里头长的那一根','长'),['cháng']);
});


test('travelling tools and a lodged bolt keep contextual readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['让得开些','短得塔维刚张嘴','笑得饭包晃']) assert.deepEqual(r(text,'得'),['de'],text);
 assert.deepEqual(r('只背着饭包','只'),['zhǐ']);
 assert.deepEqual(r('勒紧包带','勒'),['lēi']);
 assert.deepEqual(r('短矢钉在石缝里','钉'),['dìng']);
 assert.deepEqual(r('铁钉在桌上','钉'),['dīng']);
 assert.deepEqual(r('两片夹簧','夹'),['jiā']);
 assert.deepEqual(r('只背着饭包','背'),['bēi']);
 assert.deepEqual(r('饭包在背上','背'),['bèi']);
});


test('road violence retains grammatical and embedded-bolt readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['紧得发亮','疼得弯了一下','脸色白得塔维不敢叫']) assert.deepEqual(r(text,'得'),['de'],text);
 for(const text of ['只挡在胸前','只够半坐']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 assert.deepEqual(r('钉进身后废屋的门板','钉'),['dìng']);
});


test('rescue and recovery contexts preserve particles and physical actions',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['抖得厉害','牵得她脸上一紧','弯得更少','疼得一张脸灰了','叫得像不是自己的声音','动得很慢','疼得连话都骂不完整','系得太紧','伤得重','举得很高','挡不挡得住']) assert.deepEqual(r(text,'得'),['de'],text);
 for(const text of ['只扶木槽','只在匣底垫了一点','只抬到半截','只撑一会儿']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 assert.deepEqual(r('把布扎住','扎'),['zā']);
 assert.deepEqual(r('会勒住他喉咙','勒'),['lēi']);
 assert.deepEqual(r('右掌的布勒着','勒'),['lēi']);
 assert.deepEqual(r('移过了断口','了'),['le']);
 assert.deepEqual(r('也得剪开','得'),['děi']);
 assert.deepEqual(r('得送进城里','得'),['děi']);
 assert.deepEqual(r('背着她的皮袋','背'),['bēi']);
 assert.deepEqual(r('他的背上','背'),['bèi']);
 assert.deepEqual(r('坏板子铺回去了','铺'),['pū']);
 assert.deepEqual(r('是他自己系的','系'),['jì']);
 assert.deepEqual(r('系得太紧','系'),['jì']);
 assert.deepEqual(r('关系不变','系'),['xì']);
 assert.deepEqual(r('还没找着','着'),['zháo']);
 assert.deepEqual(r('没有数它','数'),['shǔ']);
 assert.deepEqual(r('数学题','数'),['shù']);
});


test('return and martial contexts preserve polyphones without changing homographs',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 for(const text of ['坐得越来越直','包得比原先厚','亮得很寻常','咬得太急','说得乱','睡得怎样','练得好','看得了','沉得不像','退得深','熟得不能再熟','放得太重','跑得勤些','看得见']) assert.deepEqual(r(text,'得'),['de'],text);
 for(const text of ['还得接着看','更得认清','自己得把每个字说准','都得他们自己问清','也得给家里写信','就得答应']) assert.deepEqual(r(text,'得'),['děi'],text);
 for(const text of ['不只半句','只跟她学','只留下其中半句','只问还有没有','只教他站着']) assert.deepEqual(r(text,'只'),['zhǐ'],text);
 for(const text of ['卷好的旧毡','袖子卷过肘']) assert.deepEqual(r(text,'卷'),['juǎn'],text);
 assert.deepEqual(r('数着前车的人头','数'),['shǔ']);
 for(const text of ['能认真教这件事','她不教吗','她说也教','只教他站着']) assert.deepEqual(r(text,'教'),['jiāo'],text);
 assert.deepEqual(r('教堂','教'),['jiào']);
 assert.deepEqual(r('互不相让地交手','地'),['de']);
 assert.deepEqual(r('猛地变成','地'),['de']);
 assert.deepEqual(r('护着手','着'),['zhe']);
 assert.deepEqual(r('挨打','挨'),['ái']);
 assert.deepEqual(r('挨近','挨'),['āi']);
 assert.deepEqual(r('得到了消息','得'),['dé']);
});


test('early martial practice keeps grammatical readings distinct from lexical ones',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('他喝得太快，说得漂亮。','得'),['de','de']);
 assert.deepEqual(r('问他练得怎样，摔得也更快。','得'),['de','de']);
 assert.deepEqual(r('这里安全得很，还撑得住。','得'),['de','de']);
 assert.deepEqual(r('鞋底擦得发白，手仍牵得紧。','得'),['de','de']);
 assert.deepEqual(r('还得再去问，他也得开口去问。','得'),['děi','děi']);
 assert.deepEqual(r('明天又得扫，谁说都得停。','得'),['děi','děi']);
 assert.deepEqual(r('三只碗，不是只往前。','只'),['zhī','zhǐ']);
 assert.deepEqual(r('只走步子，只沿绳边转身。','只'),['zhǐ','zhǐ']);
 assert.deepEqual(r('他只来得及说一句。','只'),['zhǐ']);
 assert.deepEqual(r('一沓纸放在杯底。','沓'),['dá']);
 assert.deepEqual(r('她扎短辫，袋口扎紧。','扎'),['zā','zā']);
 assert.deepEqual(r('他本能地张手，不由自主地退。','地'),['de','de']);
 assert.deepEqual(r('骡车还了没有，他说还了。','还'),['huán','huán']);
 assert.deepEqual(r('还在这里，还有一只。','还'),['hái','hái']);
 assert.deepEqual(r('卷好的图带来了。','卷'),['juǎn']);
 assert.deepEqual(r('握久了仍会疼。','了'),['le']);
 assert.deepEqual(r('空着手，感觉还清楚。','着'),['zhe']);
 assert.deepEqual(r('空着手，感觉还清楚。','还'),['hái']);
 assert.deepEqual(r('她倒问他还记不记得。','倒'),['dào']);
 assert.deepEqual(r('他摔倒了。','倒'),['dǎo']);
 assert.deepEqual(r('数过的日子写下来了。','数'),['shǔ']);
 assert.deepEqual(r('先重做普通站姿。','重'),['chóng']);
 assert.deepEqual(r('负重做工很累。','重'),['zhòng']);
 assert.deepEqual(r('她说话有点冲。','冲'),['chòng']);
});

test('recovery and early shield contexts preserve grammatical and lexical contrasts',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('妻子推着轮子，罐子还在。','子'),['zi','zi','zi']);
 assert.deepEqual(r('坐着干的活，旁边是干布。','干'),['gàn','gān']);
 assert.deepEqual(r('说得很快，硬得要慢慢嚼。','得'),['de','de']);
 assert.deepEqual(r('都得叫得应。','得'),['děi','de']);
 assert.deepEqual(r('得先问，得先停，得重查。','得'),['děi','děi','děi']);
 assert.deepEqual(r('她倒愿意听，没有摔倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('钻出篷子，看见钻头。','钻'),['zuān','zuàn']);
 assert.deepEqual(r('日头下同行，同业的同行。','行'),['xíng','háng']);
 assert.deepEqual(r('教这一件，回到教室。','教'),['jiāo','jiào']);
 assert.deepEqual(r('先重查，不增加负重。','重'),['chóng','zhòng']);
 assert.deepEqual(r('整片夹在里头。','夹'),['jiā']);
 assert.deepEqual(r('只去码头，三只船。','只'),['zhǐ','zhī']);
 assert.deepEqual(r('长得很大，绳子很长。','长'),['zhǎng','cháng']);
 assert.deepEqual(r('答得太早，挡得最好。','得'),['de','de']);
});

test('map and hand-borne practice contexts retain the intended readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('货行答应，明日行走。','行'),['háng','xíng']);
 assert.deepEqual(r('得跟着，也得走开。','得'),['děi','děi']);
 assert.deepEqual(r('闷得很，够得着，也拿得动。','得'),['de','de','de']);
 assert.deepEqual(r('她说不出没有。','没'),['méi']);
 assert.deepEqual(r('带子、垫子、袖子和法子。','子'),['zi','zi','zi','zi']);
 assert.deepEqual(r('只保一段，只记下，三只碗。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('木刨、刨木和刨土。','刨'),['bào','bào','páo']);
 assert.deepEqual(r('往里夹，夹袄另算。','夹'),['jiā','jiá']);
 assert.deepEqual(r('将相碰的挪开，将门边的拿走。','将'),['jiāng','jiāng']);
 assert.deepEqual(r('系了短绳，关系不变。','系'),['jì','xì']);
 assert.deepEqual(r('一卷画好的路图，卷边压平。','卷'),['juǎn','juǎn']);
 assert.deepEqual(r('举得像盾，短得宋远没开口，小得挤到前行。','得'),['de','de','de']);
});

 test('practice phrases distinguish vacated space, suffering hits and restrictive only',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('那一块已经空出来了。','空'),r('有空缺。','空'));
 assert.deepEqual(r('天上的天空。','空'),['kōng']);
 assert.deepEqual(r('他没挨上。','挨'),r('他挨打了。','挨'));
 assert.deepEqual(r('挨近墙边。','挨'),['āi']);
 assert.deepEqual(r('只准走，只扫到这里，一只碗。','只'),['zhǐ','zhǐ','zhī']);
});

test('blank space and after-meal nap retain their contextual readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('那块空处仍空着。','空'),['kòng','kòng']);
 assert.deepEqual(r('他空着手，看天空。','空'),['kōng','kōng']);
 assert.deepEqual(r('饭后的觉。','觉'),['jiào']);
 assert.deepEqual(r('他觉得不好。','觉'),['jué']);
 assert.deepEqual(r('只解释，只会当，只到河岔，一只轮。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
});

test('carrier exercises retain structural de and restrictive only',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('分开得很小，册子合得很慢。','得'),['de','de']);
 assert.deepEqual(r('只做这一件，只拿木头，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('他得停。','得'),['děi']);
});

test('held breath, pouring and complement particles are contextual',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('他屏住气。','屏'),['bǐng']);
 assert.deepEqual(r('门前的屏风。','屏'),['píng']);
 assert.deepEqual(r('不由得贴得紧，轻得算不上，水倒得快，烫得吸气。','得'),['de','de','de','de','de']);
 assert.deepEqual(r('水倒得很快。','倒'),['dào']);
 assert.deepEqual(r('他跌倒了。','倒'),['dǎo']);
 assert.deepEqual(r('夹走一片菜。','夹'),['jiā']);
});

test('rental visit contexts preserve grammatical and lexical readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('将门再推开，守门的大将。','将'),['jiāng','jiàng']);
 assert.deepEqual(r('屋里弄的，住在里弄。','弄'),['nòng','lòng']);
 assert.deepEqual(r('只叫人，只预备，只叫他留，只叫他把，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('扣得住，住得好，收得慢，也得重新找。','得'),['de','de','de','děi']);
});

test('ordinary guard practice distinguishes ties, complements and pouring',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('系垫，系松，关系，关系松弛。','系'),['jì','jì','xì','xì']);
 assert.deepEqual(r('带得走，守得住，拿得比他高，还得用。','得'),['de','de','de','děi']);
 assert.deepEqual(r('只须，只走，只叫换人，只在布前，一只手，一只走失的猫。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhī','zhī']);
 assert.deepEqual(r('倒水，跌倒。','倒'),['dào','dǎo']);
});

test('freight yard contexts distinguish loaded carts and aspect particles',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('重画，重量。','重'),['chóng','zhòng']);
 assert.deepEqual(r('载着布包，记载事情。','载'),['zài','zǎi']);
 assert.deepEqual(r('挪到了门边。','了'),['le']);
 assert.deepEqual(r('抱着手臂，湿得很深，只挪到门内。','着'),['zhe']);
 assert.deepEqual(r('湿得很深。','得'),['de']);
 assert.deepEqual(r('只挪到门内，一只轮。','只'),['zhǐ','zhī']);
});

test('aftermath contexts preserve return, sewing, classifiers and particles',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只留下一只，别只记学生，只看车。','只'),['zhǐ','zhī','zhǐ','zhǐ']);
 assert.deepEqual(r('留了一只好的。','只'),['zhī']);
 assert.deepEqual(r('抖得厉害，画得好。','得'),['de','de']);
 assert.deepEqual(r('去还维老师，还在这里。','还'),['huán','hái']);
 assert.deepEqual(r('缝好，裂缝。','缝'),['féng','fèng']);
 assert.deepEqual(r('试着落稳。','着'),['zhe']);
 assert.deepEqual(r('她空出的地方，天空。','空'),['kòng','kōng']);
});

test('return to practice preserves vacancy and obligation contexts',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('另一行还空着，右边空着，一行仍空着，右边空着手。','空'),['kòng','kòng','kòng','kōng']);
 assert.deepEqual(r('弯得深，想得比手快。','得'),['de','de']);
 assert.deepEqual(r('还得先，得先说，还得同。','得'),['děi','děi','děi']);
 assert.deepEqual(r('只在货行，一只手。','只'),['zhǐ','zhī']);
 assert.deepEqual(r('米拉还的，还在桌上。','还'),['huán','hái']);
 assert.deepEqual(r('水杯倒过来，人跌倒。','倒'),['dào','dǎo']);
});

test('guard meeting distinguishes restrictive only and clearing a path',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('学生只看，木头只帮手，只吃了一碗，一只看门的狗。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('先空出一条路，望见天空。','空'),['kòng','kōng']);
});

test('professional demonstration preserves looking, complements and obligation',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只在杜嵘身前，只接起一点，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('叫他看护手，看护病人。','看'),['kàn','kān']);
 assert.deepEqual(r('打得更重，留得久，得将两掌贴上，她说得看。','得'),['de','de','děi','děi']);
});

test('right-side practice preserves restrictive adverbs and vacant space',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('得让另一个知道。','得'),['děi']);
 assert.deepEqual(r('当时只记住，早课只拿空，他只拿稳，只叫他喝，只照刚才，仍只离，就只练，一只拿着碗的猴子。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('空着的地方，空着手。','空'),['kòng','kōng']);
});

test('board game narration preserves score, carrying and grammatical senses',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('立得稳，差得远，画得太像，多得像线，皱得紧。','得'),['de','de','de','de','de']);
 assert.deepEqual(r('只数了近路，只画了半边，一只羊。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('背着驮架，背着别人说坏话。','背'),['bēi','bèi']);
 assert.deepEqual(r('换成分数，安分守己。','分'),['fēn','fèn']);
 assert.deepEqual(r('找着另一张，拿着另一张。','着'),['zháo','zhe']);
 assert.deepEqual(r('得意地走到田地。','地'),['de','dì']);
});

test('shared route practice distinguishes structural and reserving senses',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只练有人走，只作边，只觉到一点，只画了凳子，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('推得重，就得拆下来。','得'),['de','děi']);
 assert.deepEqual(r('将门拉开，守门的大将。','将'),['jiāng','jiàng']);
 assert.deepEqual(r('别替她空着，她空着手。','空'),['kòng','kōng']);
});

test('escort discussion retains restrictive, grammatical and grip readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只在写价钱，只到这里，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('说得不响，签得慢，说得太快，得先看看。','得'),['de','de','de','děi']);
 assert.deepEqual(r('空着问路面，空着手。','空'),['kòng','kōng']);
 assert.deepEqual(r('册子夹在腋下，夹袄另算。','夹'),['jiā','jiá']);
 assert.deepEqual(r('他一怔。','怔'),r('怔了一下。','怔'));
});

test('contact practice retains returning, rolling, loading and connective readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('还进柜，还来的护具，还在这里。','还'),['huán','huán','hái']);
 assert.deepEqual(r('卷好，一卷书。','卷'),['juǎn','juàn']);
 assert.deepEqual(r('画得大，收得好。','得'),['de','de']);
 assert.deepEqual(r('倒挤在纸边，倒先有墨，人跌倒。','倒'),['dào','dào','dǎo']);
 assert.deepEqual(r('只拿空托，只轻贴着，只觉得眼里，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('跟着手，手着火了。','着'),['zhe','zháo']);
 assert.deepEqual(r('重新上载，记载事情。','载'),['zài','zǎi']);
});

test('household rope work preserves counting and negative receipt contexts',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('数钱，数到第五，数出第七，数学。','数'),['shǔ','shǔ','shǔ','shù']);
 assert.deepEqual(r('将门支住，守门的大将。','将'),['jiāng','jiàng']);
 assert.deepEqual(r('只送干的，一只手。','只'),['zhǐ','zhī']);
 assert.deepEqual(r('没收另外五枚，没收赃物。','没'),['méi','mò']);
 assert.deepEqual(r('两只手忽然长好，绳子很长。','长'),['zhǎng','cháng']);
 assert.deepEqual(r('说得明白，画得不好，得跟上。','得'),['de','de','děi']);
 assert.deepEqual(r('手倒没钝，人跌倒。','倒'),['dào','dǎo']);
});

test('sound cue practice distinguishes obligation, return and low loading',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('塔维说得看，说不说得清。','得'),['děi','de']);
 assert.deepEqual(r('只慢慢贴来，只叫他将，只在页角，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('不再上载，记载事情。','载'),['zài','zǎi']);
 assert.deepEqual(r('还要还够一声，还在这里。','还'),['hái','huán','hái']);
});

test('returning escort account retains restriction and physical scoring readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只停了一辆，只赶得及，只抬手指，只找回一件，只看湿不湿，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('倒不用先猜，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('骂得好，近得多。','得'),['de','de']);
 assert.deepEqual(r('划痕，计划。','划'),['huá','huà']);
});

test('damaged shield inspection distinguishes refitting and unfilled space',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('装得太靠里，说得有些硬，得留一回。','得'),['de','de','děi']);
 assert.deepEqual(r('习惯性地走到田地。','地'),['de','dì']);
 assert.deepEqual(r('只换木头，一只手。','只'),['zhǐ','zhī']);
 assert.deepEqual(r('拆了重装，重量不变。','重'),['chóng','zhòng']);
 assert.deepEqual(r('收起散线，出门散步。','散'),['sǎn','sàn']);
 assert.deepEqual(r('那点留空，看着天空。','空'),['kòng','kōng']);
});

test('ordinary return routes retain negative, amount and timing readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('倒低头，倒轮到，人跌倒。','倒'),['dào','dào','dǎo']);
 assert.deepEqual(r('没落稳，没落的家族。','没'),['méi','mò']);
 assert.deepEqual(r('看得清清楚楚，走得很神气，得在这里。','得'),['de','de','děi']);
 assert.deepEqual(r('只查回手，只试这一件，只记这一回，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('留着松量，量一量。','量'),['liàng','liáng','liáng']);
 assert.deepEqual(r('只看头一刻。','头'),['tóu']);
});

test('workshop conversation preserves teaching and complement readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只叫他指，只传了，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('去教别人，信奉宗教。','教'),['jiāo','jiào']);
 assert.deepEqual(r('看不看得懂，看得怎样，笑得筷子停了，还得再听，得到回答。','得'),['de','de','de','děi','dé']);
});

test('release trial retains counting and restrictive contexts',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('替他数，数学。','数'),['shǔ','shù']);
 assert.deepEqual(r('只先碰到，只升到，只写下，只走给，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('抬得太慢，得到回答。','得'),['de','dé']);
});

test('adult sparring preserves complement and targeting readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('握得太紧，得算你，得到回答。','得'),['de','děi','dé']);
 assert.deepEqual(r('只替凳子，一只手。','只'),['zhǐ','zhī']);
 assert.deepEqual(r('冲着宋远，冲进门。','冲'),['chòng','chōng']);
});

test('ledger and sewing keep repetition, watching and stitching distinct',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('重抄，重收，重量。','重'),['chóng','chóng','zhòng']);
 assert.deepEqual(r('看缆，看书。','看'),['kān','kàn']);
 assert.deepEqual(r('缝死，缝到，门缝。','缝'),['féng','féng','fèng']);
 assert.deepEqual(r('写得很窄，说得快了些，查得这样细，凑得很近，细得像，也得领钱，还得能。','得'),['de','de','de','de','de','děi','děi']);
 assert.deepEqual(r('倒将自己，倒叫他安静，人跌倒。','倒'),['dào','dào','dǎo']);
 assert.deepEqual(r('只给自己，一只手。','只'),['zhǐ','zhī']);
});

test('near-surface release keeps result complements and bodily growth distinct',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('留得够，听得见，得从腕侧。','得'),['de','de','děi']);
 assert.deepEqual(r('长一只脖子，绳子很长。','长'),['zhǎng','cháng']);
 assert.deepEqual(r('只垫在，只在掌心，只留这么，只离开，只留在半空，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('压卷角，一卷书。','卷'),['juǎn','juàn']);
});

test('returning traveller keeps tune, return and carrying readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只贴住，只走到那处，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('倒把那截，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('勒得发白，说得很短，吹得难听，得到回答。','得'),['de','de','de','dé']);
 assert.deepEqual(r('同样一调烦，调节。','调'),['diào','tiáo']);
 assert.deepEqual(r('还回去，还在。','还'),['huán','hái']);
 assert.deepEqual(r('夹到右臂，夹袄。','夹'),['jiā','jiá']);
});

test('announced practice keeps cloth ties, gripping and ordinary turn readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('系一条红布，关系。','系'),['jì','xì']);
 assert.deepEqual(r('还得等他，转得顺，得到回答。','得'),['děi','de','dé']);
 assert.deepEqual(r('只用空木托，只转了一点，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('夹住木条，被他夹住，夹袄。','夹'),['jiā','jiā','jiá']);
 assert.deepEqual(r('反倒歪，人跌倒。','倒'),['dào','dǎo']);
});

test('departure packing retains ties, rolling and sewn repair readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('那倒省得，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('还得拿，也得照纸，得到回答。','得'),['děi','děi','dé']);
 assert.deepEqual(r('夹在同一块，夹袄。','夹'),['jiā','jiá']);
 assert.deepEqual(r('看过才系，没系的，关系。','系'),['jì','jì','xì']);
 assert.deepEqual(r('卷在袋旁，一卷书。','卷'),['juǎn','juàn']);
 assert.deepEqual(r('新缝过，门缝。','缝'),['féng','fèng']);
 assert.deepEqual(r('拾起散绳，出门散步。','散'),['sǎn','sàn']);
});

test('clinic follow-up keeps limits, heaviness and returned notes distinct',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('放得很直，转得很小，走得顺，答得快了些，说得像什么，得到回答。','得'),['de','de','de','de','de','dé']);
 assert.deepEqual(r('卷过膝头，一卷书。','卷'),['juǎn','juàn']);
 assert.deepEqual(r('只听那句，只弯到，只做不疼，只留给受伤，只低头去拣，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('木托多重，重新。','重'),['zhòng','chóng']);
 assert.deepEqual(r('将纸还回，还在。','还'),['huán','hái']);
});

test('supported grip practice retains repeats, restriction and obligation',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只到木边，只叫他走到，只握了，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('抓得太实，想得更明白，看得眼酸，等得久，都得照着，还得借，得到回答。','得'),['de','de','de','de','děi','děi','dé']);
 assert.deepEqual(r('重走时，重量。','重'),['chóng','zhòng']);
 assert.deepEqual(r('倒比方才，人跌倒。','倒'),['dào','dǎo']);
});

test('account review distinguishes rows, repeated checking and obligations',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只在那，只在这里，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('得按他们，得到回答。','得'),['děi','dé']);
 assert.deepEqual(r('重核，重量。','重'),['chóng','zhòng']);
 assert.deepEqual(r('那一行旁，半行仓粮，抄偏的那行，那行不行，行走。','行'),['háng','háng','háng','xíng','xíng','xíng']);
});

test('return from wood trial preserves shavings, tipping and return readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('斜得很醒目，学得又快，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('卷屑，一卷书。','卷'),['juǎn','juàn']);
 assert.deepEqual(r('将鞋倒过来，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('将木头还回，还在。','还'),['huán','hái']);
 assert.deepEqual(r('只带小包，一只手。','只'),['zhǐ','zhī']);
});

test('clearing a doorway uses the disposal preposition',()=>{ assert.match(romanizeWithMap('将门口让开。').pinyin,/^jiāng/); });

test('paired practice keeps restrictive, repeat and neutral complement readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只念纸上，只叫塔维，只晃了，只帮她，只重做，只瞥到，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('重做一只框，只重做，重量。','重'),['chóng','chóng','zhòng']);
 assert.deepEqual(r('记不记得，说得有点，拨得顺，得到回答。','得'),['de','de','de','dé']);
 assert.deepEqual(r('短短地，地面。','地'),['de','dì']);
 assert.deepEqual(r('微小调节，调查。','调'),['tiáo','diào']);
 assert.deepEqual(r('倒是真的，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('布卷，一卷书。','卷'),['juǎn','juàn']);
});

test('buoy sample trade preserves contextual action and signal readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('红布还给，刚还回来的绳，还在。','还'),['huán','huán','hái']);
 assert.deepEqual(r('抱得太松，饿得很，挨得很近，袖口卷得，还得让人，找不找得到，得到回答。','得'),['de','de','de','de','děi','de','dé']);
 assert.deepEqual(r('又卷过，袖口卷得，一卷书。','卷'),['juǎn','juǎn','juàn']);
 assert.deepEqual(r('只抬了抬，只在缓水里，只靠一根管，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('新钻的孔，钻石。','钻'),['zuān','zuàn']);
 assert.deepEqual(r('钱没收着，没收物品。','没'),['méi','mò']);
 assert.deepEqual(r('水倒了，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('要同行的人，银行。','行'),['xíng','háng']);
 assert.deepEqual(r('难听的调，调节。','调'),['diào','tiáo']);
});

test('observing a defender keeps seeing separate from guarding',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('想看守的人，看守仓库。','看'),['kàn','kān']);
 assert.deepEqual(r('只认腰侧，只带了一壶，一只手。','只'),['zhǐ','zhǐ','zhī']);
});

test('empty carrier review keeps restriction and obligation readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('得另说，得到回答。','得'),['děi','dé']);
 assert.deepEqual(r('只拿一张，只记今天，一只手。','只'),['zhǐ','zhǐ','zhī']);
});

test('meal and paper boat keep gripping, return and rubbing readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('布包夹在，先夹走，夹袄。','夹'),['jiā','jiā','jiá']);
 assert.deepEqual(r('还给他要不要，晚上还给他，还在。','还'),['huán','huán','hái']);
 assert.deepEqual(r('拓样，开拓。','拓'),['tà','tuò']);
 assert.deepEqual(r('倒想先缩，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('写得漂亮，得到回答。','得'),['de','dé']);
});

test('keeping drawings distinguishes restriction and a clasped sheet',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只交一张，只交写得，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('把图夹好，夹袄。','夹'),['jiā','jiá']);
});

test('hairline carrier lift keeps aspect, gripping and complement readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('画着手，着火。','着'),['zhe','zháo']);
 assert.deepEqual(r('夹在桌旁，夹袄。','夹'),['jiā','jiá']);
 assert.deepEqual(r('只在桌边，只试这一线，只觉得右边，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('抓得越紧，压得很清楚，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('同起初一样，一二三。','一'),['yí','yī']);
});

test('inspection distinguishes remeasurement from weight and withheld return',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('要重量，重量。','重'),['chóng','zhòng']);
 assert.deepEqual(r('要重量，重量。','量'),['liáng','liàng']);
 assert.deepEqual(r('按着不还，还在。','还'),['huán','hái']);
 assert.deepEqual(r('松得太早，得到回答。','得'),['de','dé']);
 assert.deepEqual(r('话倒把，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('不只在提，一只手。','只'),['zhǐ','zhī']);
});

test('familiar stop cue retains obligation and restrictive readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('还得听，得到回答。','得'),['děi','dé']);
 assert.deepEqual(r('只同宋远，一只手。','只'),['zhǐ','zhī']);
});

test('early peer practice keeps complement and restrictive readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('起得比，答得慢，退得少，还得去取，得到回答。','得'),['de','de','de','děi','dé']);
 assert.deepEqual(r('腋下一夹，夹袄。','夹'),['jiā','jiá']);
 assert.deepEqual(r('只一小段，只碰布，只替自己，只为了，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('倒肯，人跌倒。','倒'),['dào','dǎo']);
});
test('marker practice keeps complements, copied lines and only distinct',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('慢得连自己都嫌难看，画得很稳，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('只空手再走，只收拾，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('那行抄错的字，行走。','行'),['háng','xíng']);
});
test('street dialogue distinguishes voice volume, complements and healing',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('磨得漂亮，答得太响，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('只听清后头，一只手。','只'),['zhǐ','zhī']);
 assert.deepEqual(r('倒没有，倒真想，人跌倒。','倒'),['dào','dào','dǎo']);
 assert.deepEqual(r('声量，测量。','量'),['liàng','liáng']);
 assert.deepEqual(r('手长好，长短。','长'),['zhǎng','cháng']);
});

test('paper boats retain restrictive, complement and classifier readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只到小腿，只来笑，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('说得很认真，站得最稳，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('倒真能，人跌倒。','倒'),['dào','dǎo']);
 assert.deepEqual(r('胆子，子女。','子'),['zi','zǐ']);
});
test('stopping rehearsal distinguishes manner, written lines and growing',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('听得更清楚，推得更远，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('整行圈，行走。','行'),['háng','xíng']);
 assert.deepEqual(r('便长到该接住的地方，长短。','长'),['zhǎng','cháng']);
});
test('notice conversation retains ordinary still and obligation',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只看教习，只摆一摆，只走自己，只讲述，只瞧木条，只认过，只讲学到，一只手。','只'),Array(7).fill('zhǐ').concat('zhī'));
 assert.deepEqual(r('还想问，归还。','还'),['hái','huán']);
 assert.deepEqual(r('说得很慢，自己得留出，得到回答。','得'),['de','děi','dé']);
});
test('public sparring keeps hits, counted blows and ability complements distinct',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只用自己平日，只隔着外头，只认这两处，只拿第一下，一只手。','只'),Array(4).fill('zhǐ').concat('zhī'));
 assert.deepEqual(r('听得脸，挡得住，还得有地方，得到回答。','得'),['de','de','děi','dé']);
 assert.deepEqual(r('数谁多挨一记，数字。','数'),['shǔ','shù']);
 assert.deepEqual(r('挨了一下，挨近。','挨'),['ái','āi']);
 assert.deepEqual(r('打着么，打着谁，看着。','着'),['zháo','zháo','zhe']);
});
test('ordinary retreat dialogue retains manner and obligation without changing classifiers',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('堵得不许，走得慢，说得太小声，赶得上，那得学，就得另看，得到回答。','得'),['de','de','de','de','děi','děi','dé']);
 assert.deepEqual(r('只走早，只看木条，只不想把，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('倒问坏，人跌倒。','倒'),['dào','dǎo']);
});

test('clinic and supported standing retain complement, line and growth readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('答得太快，举得像，够不够得到，得到回答。','得'),['de','de','de','dé']);
 assert.deepEqual(r('夹在画坏的那页，夹袄。','夹'),['jiā','jiá']);
 assert.deepEqual(r('最后那行，行走。','行'),['háng','xíng']);
 assert.deepEqual(r('长了声音，长短。','长'),['zhǎng','cháng']);
 assert.deepEqual(r('咳了一声，会咳的包。','咳'),['ké','ké']);
 assert.deepEqual(r('只放到膝前，只认谁，只碰空架，一只手。','只'),['zhǐ','zhǐ','zhǐ','zhī']);
});
test('yard language distinguishes obligation and showing from guarding',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('也得留在门外，得到回答。','得'),['děi','dé']);
 assert.deepEqual(r('看门柱旁，看门人。','看'),['kàn','kān']);
 assert.deepEqual(r('只来坐一会儿，一只手。','只'),['zhǐ','zhī']);
});
test('freight dialogue retains negated collection, gripping and manner',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('没收铜片，没收财产。','没'),['méi','mò']);
 assert.deepEqual(r('磨得起毛，还得交差，得到回答。','得'),['de','děi','dé']);
 assert.deepEqual(r('只在横线旁，只留两栏时间，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('也夹进去，夹袄。','夹'),['jiā','jiá']);
});
test('repair consultation distinguishes having to wait from obtaining',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('得等人拆开，得到回答。','得'),['děi','dé']);
});

test('workshop dialogue distinguishes finding, manner, restriction and obligation',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('找着米拉时，看着。','着'),['zháo','zhe']);
 assert.deepEqual(r('说得重，放得歪，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('只画成，只讲自己看见，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('还得转肩，得到回答。','得'),['děi','dé']);
});
test('standing release and professional report retain contextual readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('只离裸面一点，只受托看旧伤，一只手。','只'),['zhǐ','zhǐ','zhī']);
 assert.deepEqual(r('就得回来收，得到回答。','得'),['děi','dé']);
 assert.deepEqual(r('大得多，拎得威风，得到回答。','得'),['de','de','dé']);
 assert.deepEqual(r('把册子还给他，还在。','还'),['huán','hái']);
});
test('context distinguishes obligation, description, and restriction', () => {
  const reading = (text, char) => {
    const map = romanizeWithMap(text);
    return map.pinyin.slice(...map.spans[map.srcChars.indexOf(char)]);
  };
  assert.equal(reading('那得看你说的是哪个儿子', '得'), 'děi');
  assert.equal(reading('离得远', '得'), 'de');
  assert.equal(reading('笑得咳嗽', '得'), 'de');
  assert.equal(reading('只用普通工人', '只'), 'zhǐ');
  assert.equal(reading('他冲楼梯口问', '冲'), 'chòng');
  assert.equal(reading('卷帘已经落了地', '卷'), 'juǎn');
  assert.equal(reading('名字倒挺合适', '倒'), 'dào');
  assert.equal(reading('指尖黄得发亮', '得'), 'de');
  assert.equal(reading('只托一下', '只'), 'zhǐ');
  assert.equal(reading('数到三就放手', '数'), 'shǔ');
  assert.equal(reading('穿皮鞋的人还在咳', '咳'), 'ké');
  assert.equal(reading('一个人走得快', '得'), 'de');
  assert.equal(reading('这回只用指腹碰石腕', '只'), 'zhǐ');
  assert.equal(reading('你倒舍得松手', '倒'), 'dào');
  assert.equal(reading('陈鹤又咳起来', '咳'), 'ké');
  assert.equal(reading('两行隔得太近', '得'), 'de');
  assert.equal(reading('摘了眼镜才看得见', '得'), 'de');
  assert.equal(reading('你待会儿要是找得着', '得'), 'de');
  assert.equal(reading('你待会儿要是找得着', '着'), 'zháo');
  assert.equal(reading('领副本也得签字', '得'), 'děi');
  assert.equal(reading('笔却夹在单子里', '夹'), 'jiā');
  assert.equal(reading('我还得给你带话', '得'), 'děi');
  assert.equal(reading('卷得很紧', '卷'), 'juǎn');
  assert.equal(reading('一松手就往回卷', '卷'), 'juǎn');
  assert.equal(reading('你倒挺懂', '倒'), 'dào');
  assert.equal(reading('他还得挨冻', '挨'), 'ái');
  assert.equal(reading('取件人得亲手把环取下来', '得'), 'děi');
  assert.equal(reading('看得比看自己的名字还久', '得'), 'de');
  assert.equal(reading('只留在我这儿', '只'), 'zhǐ');
  assert.equal(reading('她把手机还给林迟', '还'), 'huán');
  assert.equal(reading('第二张得把屏幕转一转', '得'), 'děi');
  assert.equal(reading('她住得近', '得'), 'de');
  assert.equal(reading('你起得来吗', '得'), 'de');
  assert.equal(reading('铁丝也勒手', '勒'), 'lēi');
  assert.equal(reading('他把它褪下来', '褪'), 'tùn');
  assert.equal(reading('魏姨找着了盖子', '着'), 'zháo');
  assert.equal(reading('今晚只设了一个铃', '只'), 'zhǐ');
  assert.equal(reading('窗台上的旧毛巾冻了一宿', '宿'), 'xiǔ');
  assert.equal(reading('车斗里横着一排长管', '长'), 'cháng');
  assert.equal(reading('明早还得去下一家', '得'), 'děi');
  assert.equal(reading('魏姨扫得发亮', '得'), 'de');
  assert.equal(reading('我得把话说清楚', '得'), 'děi');
  assert.equal(reading('回得还挺快', '得'), 'de');
  assert.equal(reading('他的脚够不着地', '着'), 'zháo');
  assert.equal(reading('他没见着', '着'), 'zháo');
  assert.equal(reading('倒像是手套小了', '倒'), 'dào');
  assert.equal(reading('她只回了三个字', '只'), 'zhǐ');
  assert.equal(reading('只拍了一截线', '只'), 'zhǐ');
  assert.equal(reading('线细得多', '得'), 'de');
  assert.equal(reading('得看过才知道', '得'), 'děi');
  assert.equal(reading('我得回来开门', '得'), 'děi');
  assert.equal(reading('隔着一条巷子都听得见', '得'), 'de');
  assert.equal(reading('纸角捏得发软', '得'), 'de');
  assert.equal(reading('那就得装走', '得'), 'děi');
  assert.equal(reading('得我跟着去点', '得'), 'děi');
  assert.equal(reading('他们只数箱子', '只'), 'zhǐ');
  assert.equal(reading('他们只数箱子', '数'), 'shǔ');
  assert.equal(reading('自己倒往后退了半步', '倒'), 'dào');
  assert.equal(reading('我一会儿要数。', '数'), 'shǔ');
  assert.equal(reading('每根指头都看得分明', '得'), 'de');
  assert.equal(reading('只打了四个字', '只'), 'zhǐ');
  assert.equal(reading('要只看照片', '只'), 'zhǐ');
  assert.equal(reading('你数你的', '数'), 'shǔ');
  assert.equal(reading('你照得到吗', '得'), 'de');
  assert.equal(reading('何九只给他看最下面一行', '只'), 'zhǐ');
  assert.equal(reading('哪条线都看得清', '得'), 'de');
  assert.equal(reading('图上只拍进半面箱壁', '只'), 'zhǐ');
  assert.equal(reading('他只瞥见有个名字', '只'), 'zhǐ');
  assert.equal(reading('底板上的字挨得紧', '得'), 'de');
  assert.equal(reading('林迟看着床上的工牌', '着'), 'zhe');
  assert.equal(reading('绳不用还', '还'), 'huán');
  assert.equal(reading('挂绳卡在窗框里', '卡'), 'qiǎ');
});

test('blocking dialogue keeps complements from broad obligation contexts',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('被夹住，夹袄。','夹'),['jiā','jiá']);
 assert.deepEqual(r('借得硬些，借得更多，笑得将纸折起，得将纸收好，得到回答。','得'),['de','de','de','děi','dé']);
});
test('supported grip and letter keep growth, aspect and physical strap readings',()=>{
 const r=(text,char)=>{const m=romanizeWithMap(text);return m.srcChars.flatMap((c,i)=>c===char?[m.pinyin.slice(...m.spans[i])]:[]);};
 assert.deepEqual(r('攥得太紧，还得重新看，得到回答。','得'),['de','děi','dé']);
 assert.deepEqual(r('只带着空架，一只手。','只'),['zhǐ','zhī']);
 assert.deepEqual(r('长重了，长短。','长'),['zhǎng','cháng']);
 assert.deepEqual(r('托着手臂，着火。','着'),['zhe','zháo']);
 assert.deepEqual(r('勒肩，勒索。','勒'),['lēi','lè']);
});
