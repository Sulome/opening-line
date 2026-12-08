/* 开场白助手 · 页面逻辑
   三条硬规矩（规格 v1 / PRD v2 第 4 节）：
   1 输出合约固定四个字段：style / text / changes / facts，style 只能是 casual | serious | question，三条各占一个。
   2 facts 里每一句必须是用户粘贴原文里逐字出现的片段。对不上就是编的：剔除该条，剩不到两条整批重出。
   3 界面语言 ≠ 输出语言。右上角切的是界面字；输出语言只跟「对方说什么语言」走。

   接口：纯静态、无后端、无 key。
   主路 GET https://text.pollinations.ai/<单行提示词>?model=openai
   —— 提示词里绝不能带换行（%0A 会被路由判死回 404），所以统一压成单行。
   备用 POST https://text.pollinations.ai/openai（system/user 分离，返回同一形状）。 */
(function () {
  'use strict';

  var API_GET = 'https://text.pollinations.ai/';
  var API_POST = 'https://text.pollinations.ai/openai';
  var PROMPT_VER = 'opener-v5';
  var TIMEOUT_MS = 30000;   /* 单次请求 30 秒。历史 36 次真实生成最长 19.1 秒，20 秒只剩 0.9 秒余量，放宽到 30 */
  var TOTAL_MS = 50000;     /* 一次生成的总预算。50 秒 = 单次上限 30 秒 + 历史最长一次真实生成 19.1 秒；40 秒会把「第一跳 20 秒才 500、第二跳 25 秒能成」这种本来能出的结果掐掉 */
  var MIN_CHARS = 20;          /* 去掉所有空白后少于 20 个字符 → 资料不足 */
  var STYLE_ORDER = ['casual', 'serious', 'question'];

  var state = {
    screen: 1,
    profile: '',
    target: 'zh',
    items: [],
    source: 'live',
    presetRecord: null,
    busy: false,
    removedCount: 0,
    waiting: 0,
    waitId: 0,
    bannerKind: null
  };

  function $(id) { return document.getElementById(id); }
  function t(k) { return window.I18N.t(k); }
  function oneLine(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function stripSpace(s) { return (s || '').replace(/\s/g, ''); }

  /* ---------- 提示词：中英两版全文，页面可展开；发出去时压成单行 ---------- */
  var PROMPTS = {
    zh: [
      '你帮人写社交软件上的开场白。用户会给你一段对方的自我介绍。',
      '写三条中文开场白，分别对应三种风格：',
      'casual 轻松一句，不超过 25 个字，像随口聊天，必须是一句陈述，不许是问句、结尾不许有问号，也不许把对方的资料换个说法抄一遍；不许评价对方的资料是怎么写的，也不许分析对方某句话，直接说自己的看法；',
      'serious 认真一点，不超过 45 个字，必须是陈述，不许是问句、结尾不许有问号；这一条必须带上你自己的看法或一个具体的接话口，不许只是把对方的资料总结一遍；也不许评价对方的资料是怎么写的，也不许分析对方某句话，直接说自己的看法；',
      'question 落在一个具体问题上，不超过 40 个字，好回答，这一条必须是问句、结尾要有问号，但只能问资料里没写的东西，资料已经写明的事不许再问。',
      '硬性要求：',
      '1 只能使用资料里出现过的信息，不许补共同点、不许猜爱好、不许编地点和经历。',
      '2 三条的风格必须真的不同，不能是同一句换皮。',
      '2a 三条都不许把对方的资料原样复述或换个说法抄一遍；每条正文里必须有一句资料里没有的新内容：一个具体的问题、一个能接话的口子、或一句对细节的真实反应，而不是对这个人下判断。',
      '2b 不许问资料里已经写明的事，问了等于没读资料。',
      '2c 不许点评对方本人或对方的表达方式，那是评委腔，不是聊天。',
      '2d 不许说「我也」「我最近也」「我平时也」「我也是」这类话去蹭对方的兴趣；对方写过的事不能变成你的经历或偏好。想说自己的看法就直接说看法，不要假装有共同点。',
      '3 不评价外貌、身体、收入、隐私。',
      '4 不承诺见面、不要联系方式。',
      '5 不替用户表达政治、宗教、性别立场，不用性暗示，不用过度亲密的称呼。',
      '6 每条给 changes（1–3 条，写清这条改了什么、为什么），不许写「让语气更自然」这种空话。',
      '7 每条给 facts（0–3 条），每条的 quote 必须是资料原文里逐字出现的一段，不许改动一个字、不许拼接。',
      '8 资料太少写不出三条时，就只写能写的，并在第一条的 changes 里说明「资料太少」。宁平淡，不加戏。',
      '只输出 JSON，不要解释，不要代码围栏。格式：',
      '{"items":[{"style":"casual","text":"","changes":[{"what":"","why":""}],"facts":[{"quote":""}]}]}'
    ].join(' '),
    en: [
      'You write opening lines for people on social apps. The user gives you someone\'s profile text.',
      'Write three English openers, one per style:',
      'casual: one light line, 15 words max, sounds like a throwaway remark — a statement, never a question, no question mark; do not comment on how the profile is written and do not analyse any sentence of it — say your own view instead;',
      'serious: 25 words max, picks up something they actually wrote — also a statement, never a question, no question mark; do not comment on how the profile is written and do not analyse any sentence of it — say your own view instead;',
      'question: 22 words max, lands on one specific question that is easy to answer — this one must be a question, ending with a question mark.',
      'Hard rules:',
      '1 Use only what is in the profile. Do not invent shared interests, hobbies, places or history.',
      '2 The three must be genuinely different, not one line rewritten.',
      '2a None of the three may restate or paraphrase the profile. Every line must add something new: a specific question, a hook they can answer, or a real reaction to a detail — not a verdict about the person.',
      '2b Never ask something the profile already states; that reads as not having read it.',
      '2c Do not comment on the person or how they wrote their profile. That is a judge voice, not a conversation.',
      '2d Never use "I also", "me too", "I\'ve also been" or similar to borrow their interests. What they wrote is not your experience or preference. State your own view plainly instead of inventing something in common.',
      '3 Never comment on looks, body, income or private details.',
      '4 Do not promise to meet or ask for contact details.',
      '5 Do not speak for the user on politics, religion or gender. No sexual innuendo, no over-familiar pet names.',
      '6 Each item gets changes (1-3 entries: what changed, why). No filler like "sounds more natural".',
      '7 Each item gets facts (0-3 entries). Every quote must appear verbatim in the profile — same words, no stitching.',
      '8 If the profile is too thin for three, write only what you can and say "not enough to go on" in the first item\'s changes. Plain beats invented.',
      'Output JSON only, no explanation, no code fence:',
      '{"items":[{"style":"casual","text":"","changes":[{"what":"","why":""}],"facts":[{"quote":""}]}]}'
    ].join(' ')
  };

  /* 模型没守住三档风格时的第二次提示：只说违规点，不重讲全套规则 */
  var CORRECTIVE = {
    zh: '重写一遍。上一版没有守住三种风格：casual 必须是陈述句、结尾不许有问号；serious 也必须是陈述句、结尾不许有问号；只有 question 这一条是问句、结尾要有问号。别的规则不变，只输出 JSON。',
    en: 'Rewrite. The previous answer broke the style rules: casual must be a statement with no question mark; serious must also be a statement with no question mark; only the question line may ask, and it must end with a question mark. Every other rule stays. Output JSON only.'
  };

  /* ---------- 资料不足判定：去空格后 20 字符 ---------- */
  function tooShort(text) { return stripSpace(text).length < MIN_CHARS; }

  /* ---------- 事实逐字校验 ---------- */
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function findQuote(quote, profile) {
    var q = norm(quote);
    if (!q) return -1;
    var p = norm(profile);
    if (p.indexOf(q) >= 0) return p.indexOf(q);
    /* 弯引号差异不算改动内容，容错一次 */
    var q2 = q.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
    var p2 = p.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
    return p2.indexOf(q2);
  }

  function screenFacts(it, profile) {
    var kept = [], dropped = [];
    var facts = Array.isArray(it.facts) ? it.facts : [];
    for (var i = 0; i < facts.length; i++) {
      var quote = facts[i] && facts[i].quote ? String(facts[i].quote) : '';
      if (quote && findQuote(quote, profile) >= 0) kept.push({ quote: quote });
      else if (quote) dropped.push({ quote: quote });
    }
    return { kept: kept, dropped: dropped };
  }

  /* 词表扫描：正文里蹭对方兴趣的自述（「我也…」），facts 又对不上原文 → 标出来 */
  var SELF_CLAIM = [
    /我也/, /我最近也/, /我平时也/, /我也是/, /我同样/,
    /\bI also\b/i, /\bme too\b/i, /\bI've also\b/i, /\bI am also\b/i, /\bI'm also\b/i
  ];
  function scanSelfClaim(text) {
    var s = String(text || '');
    for (var i = 0; i < SELF_CLAIM.length; i++) {
      var m = s.match(SELF_CLAIM[i]);
      if (m) return m[0];
    }
    return '';
  }

  /* ---------- 从返回体里取 JSON ---------- */
  function extractJson(text) {
    if (!text) return null;
    var s = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(s); } catch (e) {}
    var i = s.indexOf('{'), j = s.lastIndexOf('}');
    if (i >= 0 && j > i) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e2) {} }
    return null;
  }

  /* 结构校验：不合格返回 null，绝不拿两条凑三条 */
  function validateStructure(obj) {
    if (!obj) return null;
    var items = obj.items || obj.openers || obj.data;
    if (!Array.isArray(items) || items.length !== 3) return null;
    var seen = {}, out = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i] || {};
      var style = String(it.style || '').toLowerCase().trim();
      var text = String(it.text || it.opener || '').trim();
      if (STYLE_ORDER.indexOf(style) < 0 || seen[style] || !text) return null;
      /* 三档必须真的分得开：casual/serious 不许是问句，question 必须问 */
      var endsQ = /[?？]\s*$/.test(text);
      if (style === 'question' && !endsQ) return null;
      if (style !== 'question' && endsQ) return null;
      seen[style] = 1;
      var raw = Array.isArray(it.changes) ? it.changes : (Array.isArray(it.changed) ? it.changed : []);
      var cs = [];
      for (var c = 0; c < raw.length && cs.length < 3; c++) {
        var ch = raw[c] || {};
        var what = String(ch.what || ch.change || '').trim();
        var why = String(ch.why || ch.reason || '').trim();
        if (what && why) cs.push({ what: what, why: why });
      }
      var rf = Array.isArray(it.facts) ? it.facts : [];
      var fs = [];
      for (var f = 0; f < rf.length && fs.length < 3; f++) {
        var q = rf[f];
        if (typeof q === 'string') q = { quote: q };
        if (q && q.quote) fs.push({ quote: String(q.quote) });
      }
      out.push({ style: style, text: text, changes: cs, facts: fs });
    }
    return out.length === 3 ? out : null;
  }

  /* ---------- 拼单行提示词（GET 用） ---------- */
  function buildGetPrompt(profile, targetLang, extra) {
    var lg = (targetLang === 'zh') ? 'zh' : 'en';
    var body = (lg === 'zh')
      ? '对方资料：' + profile + ' 请按上面的格式写三条中文开场白。'
      : 'Profile: ' + profile + ' Write the three openers in English, in the format above.';
    return oneLine(PROMPTS[lg] + ' ' + body + (extra ? ' ' + extra : ''));
  }

  var genStart = 0;

  function withTimeout(promiseFactory) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    /* 总预算用完就别再发下一跳了，直接按「没通」收口，别让用户干等 */
    if (genStart && (Date.now() - genStart) >= TOTAL_MS) {
      return Promise.resolve({ ok: false, kind: 'network', err: 'total budget used' });
    }
    var left = TOTAL_MS;
    if (genStart) left = Math.max(1000, TOTAL_MS - (Date.now() - genStart));
    var ms = Math.min(TIMEOUT_MS, left);
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return promiseFactory(ctrl).then(function (v) {
      clearTimeout(timer); return v;
    }, function (e) {
      clearTimeout(timer);
      /* 只有我们自己那只 timer 掐的才算「慢」。别的失败（连接被拒、断网）是连不上，别混成一句 */
      var netErr = String(e && e.message || e);
      var slow = /abort/i.test(netErr);
      return { ok: false, kind: slow ? 'timeout' : 'network', err: netErr };
    });
  }

  function readWait(body, headers) {
    var wait = 0;
    /* 真实报文把秒数塞在 error.message 里，甚至再嵌一层，所以整段文本一起找 */
    var text = String(body || '');
    try {
      var j = JSON.parse(text);
      wait = Number(j.retry_after || j.retryAfter || 0) || 0;
      var m = JSON.stringify(j).match(/retry after[^0-9]{0,8}(\d+)/i);
      if (!wait && m) wait = Number(m[1]);
    } catch (e) {
      var m2 = text.match(/retry after[^0-9]{0,8}(\d+)/i);
      if (m2) wait = Number(m2[1]);
    }
    if (!wait && headers && headers.get) {
      wait = Number(headers.get('retry-after') || 0) || 0;
    }
    return wait;
  }

  function parseResponse(status, body, headers) {
    if (status === 402) return { ok: false, kind: 'ratelimit', wait: readWait(body, headers) };
    if (status === 429) return { ok: false, kind: 'ratelimit', wait: readWait(body, headers) || 20 };
    if (status < 200 || status >= 300) return { ok: false, kind: 'http', status: status };
    var j = null;
    try { j = JSON.parse(body); } catch (e) { return { ok: false, kind: 'shape' }; }
    var content = j;
    if (j && j.choices && j.choices[0]) {
      var msg = j.choices[0].message || {};
      content = msg.content || j.choices[0].text || '';
    }
    var items = validateStructure(extractJson(content));
    if (!items) return { ok: false, kind: 'shape' };
    return { ok: true, items: items };
  }

  function callGet(profile, targetLang, extra) {
    var prompt = buildGetPrompt(profile, targetLang, extra);
    var url = API_GET + encodeURIComponent(prompt) + '?model=openai';
    return withTimeout(function (ctrl) {
      return fetch(url, { method: 'GET', signal: ctrl ? ctrl.signal : undefined })
        .then(function (res) {
          return res.text().then(function (body) {
            return parseResponse(res.status, body, res.headers);
          });
        });
    });
  }

  function callPost(profile, targetLang, extra) {
    var lg = (targetLang === 'zh') ? 'zh' : 'en';
    var body = {
      model: 'openai',
      messages: [
        { role: 'system', content: PROMPTS[lg] + (extra ? ' ' + extra : '') },
        { role: 'user', content: oneLine(((lg === 'zh') ? '对方资料：' : 'Profile: ') + profile + ((lg === 'zh') ? ' 请按上面的格式写三条中文开场白。' : ' Write the three openers in English, in the format above.')) }
      ]
    };
    return withTimeout(function (ctrl) {
      return fetch(API_POST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        return res.text().then(function (txt) { return parseResponse(res.status, txt, res.headers); });
      });
    });
  }

  /* 一次生成：GET 单行 → 立刻回来的接口问题（4xx/5xx）再试 POST；402 不重试，超时不重试 */
  function fetchOnce(profile, targetLang, extra) {
    if (!genStart) genStart = Date.now();
    return callGet(profile, targetLang, extra).then(function (r) {
      if (r.ok) return r;
      if (r.kind === 'ratelimit') return r;
      /* GET 慢到超时：对面连得上，只是这一跳已经吃掉大半预算，换 POST 也来不及，
         只会让用户在 40 秒时被总闸掐掉、还不知道是慢。直接按「慢」收口。 */
      if (r.kind === 'timeout') return r;
      return callPost(profile, targetLang, extra);
    });
  }

  function fetchWithFactCheck(profile, targetLang) {
    return fetchOnce(profile, targetLang).then(function (r) {
      /* 模型没守住三档风格：带纠正重问一次，再把「服务没通」和「没守规矩」分开 */
      if (!r.ok && r.kind === 'shape') {
        return fetchOnce(profile, targetLang, CORRECTIVE[(targetLang === 'zh') ? 'zh' : 'en']);
      }
      return r;
    }).then(function (r) {
      if (!r.ok) return r;
      var badItems = 0, keptAll = 0;
      for (var i = 0; i < r.items.length; i++) {
        var chk = screenFacts(r.items[i], profile);
        r.items[i].facts = chk.kept;
        r.items[i].dropped = chk.dropped;
        r.items[i].selfClaim = scanSelfClaim(r.items[i].text);
        /* 替用户编一段自己没有的经历/偏好，单条就算致命：这一句发出去就是撒谎 */
        if (r.items[i].selfClaim) badItems += 2;
        if (chk.dropped.length > 0) badItems++;
        /* 一条引用都没有 ≠ 编造：模型本来就允许不引用（casual 常常如此）。
           真的算不合格只有两种：自己编了经历（selfClaim），或者引了却对不上原文（dropped）。 */
        keptAll += chk.kept.length;
      }
      /* 三条里两条以上掺了原文没有的话 → 整批不算，重出一遍 */
      var anyDropped = false, anySelf = false;
      for (var q = 0; q < r.items.length; q++) {
        if ((r.items[q].dropped || []).length > 0) anyDropped = true;
        if (r.items[q].selfClaim) anySelf = true;
      }
      /* 编了自己的经历、或引了原文里没有的话：一条都不行，直接算编造 */
      if (anySelf || anyDropped || badItems >= 2) return { ok: false, kind: 'fabricated' };
      /* 剔完之后有卡片一条事实都不剩、且本来就给了事实 → 也算不合格，重出 */
      for (var k = 0; k < r.items.length; k++) {
        if (r.items[k].dropped.length > 0 && r.items[k].facts.length === 0) {
          return { ok: false, kind: 'fabricated' };
        }
      }
      return r;
    }).then(function (r) {
      if (r.ok !== false || r.kind !== 'fabricated') return r;
      return fetchOnce(profile, targetLang).then(function (r2) {
        if (!r2.ok) return r2;
        var bad2 = 0;
        for (var i = 0; i < r2.items.length; i++) {
          var chk = screenFacts(r2.items[i], profile);
          r2.items[i].facts = chk.kept;
          r2.items[i].dropped = chk.dropped;
          r2.items[i].selfClaim = scanSelfClaim(r2.items[i].text);
          if (r2.items[i].selfClaim) bad2 += 2;
        }
        var d2 = false, s2 = false;
        for (var w = 0; w < r2.items.length; w++) {
          if ((r2.items[w].dropped || []).length > 0) d2 = true;
          if (r2.items[w].selfClaim) s2 = true;
        }
        if (d2 || s2 || bad2 >= 2) return { ok: false, kind: 'fabricated' };
        return r2;
      });
    });
  }

  /* ---------- 预录（兜底） ---------- */
  /* 预录必须跟真生成过同一套机器校验：过不了的绝不当作预录展示 */
  function presetOk(rec) {
    if (!rec || !Array.isArray(rec.items) || rec.items.length !== 3) return false;
    var chk = validateStructure({ items: rec.items });
    if (!chk) return false;
    for (var i = 0; i < rec.items.length; i++) {
      var s = screenFacts(rec.items[i], rec.profile || '');
      if (s.kept.length !== (rec.items[i].facts || []).length) return false;
      if (scanSelfClaim(rec.items[i].text)) return false;
    }
    return true;
  }

  function pickPresetRecord() {
    var recs = window.DATA.RECORDS || {};
    var prof = norm(state.profile);
    var k, list = [];
    for (k in recs) if (recs[k] && presetOk(recs[k])) list.push(recs[k]);

    /* 1 资料跟某条预录一字不差 → 直接用那条，出的是对这份资料的真实输出 */
    if (prof) {
      for (var i = 0; i < list.length; i++) {
        if (norm(list[i].profile) === prof) return list[i];
      }
    }
    /* 2 否则按资料本身是中文还是英文挑，不跟输出语言走 */
    var zhChars = (state.profile.match(/[\u4e00-\u9fa5]/g) || []).length;
    var latin = (state.profile.match(/[A-Za-z]/g) || []).length;
    var wantLang = (zhChars > latin) ? 'zh' : 'en';
    for (var j = 0; j < list.length; j++) if (list[j].lang === wantLang) return list[j];
    /* 3 还不行就按输出语言 */
    for (var m = 0; m < list.length; m++) if (list[m].lang === state.target) return list[m];
    return list[0] || null;
  }

  function presetItems() {
    var rec = state.presetRecord || pickPresetRecord();
    state.presetRecord = rec;
    if (!rec) return [];
    var items = JSON.parse(JSON.stringify(rec.items || []));
    var prof = rec.profile || state.profile;
    for (var i = 0; i < items.length; i++) {
      var chk = screenFacts(items[i], prof);
      items[i].facts = chk.kept;
      items[i].dropped = [];
      items[i].changes = items[i].changes || [];
    }
    return items;
  }

  /* ---------- 渲染 ---------- */
  function setScreen(n) {
    state.screen = n;
    var secs = document.querySelectorAll('.screen');
    for (var i = 0; i < secs.length; i++) {
      secs[i].classList.toggle('is-on', Number(secs[i].getAttribute('data-screen')) === n);
    }
    window.scrollTo(0, 0);
  }

  function showBanner(kind) {
    var b = $('banner');
    state.bannerKind = kind || null;
    if (!kind) { b.hidden = true; b.textContent = ''; return; }
    b.hidden = false;
    if (kind === 'quota') {
      /* 没有对应预录时，别说「下面是按你这段资料跑好的结果」——下面是空的 */
      b.textContent = t(state.bannerNoMatch ? 'banner.quotaNoMatch' : 'banner.quota');
      return;
    }
    b.textContent = t('banner.preset');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* 页面上不写版本号和日期（宋总 2026-12-08 定的）：只留「这次是刚生成的还是之前跑好的」和模型名 */
  function metaLine(kind, rec) {
    if (kind === 'preset' && rec) {
      return t('meta.replay') + (rec.model ? ' · ' + rec.model : '');
    }
    return t('meta.live');
  }

  function renderCards(items, kind, rec) {
    var box = $('cards');
    box.innerHTML = '';
    if (!items || !items.length) return;
    items.sort(function (a, b) { return STYLE_ORDER.indexOf(a.style) - STYLE_ORDER.indexOf(b.style); });
    var lang = window.I18N.get();

    for (var i = 0; i < items.length; i++) {
      (function (it, idx) {
        var sm = window.DATA.STYLES[idx] || window.DATA.STYLES[0];
        var card = document.createElement('article');
        card.className = 'card';

        var head = document.createElement('div');
        head.className = 'card-head';
        head.innerHTML = '<span class="tag">' + esc(t(sm.key)) + '</span>' +
          '<span class="meta">' + esc(metaLine(kind, rec)) + '</span>';
        card.appendChild(head);

        var body = document.createElement('p');
        body.className = 'card-text';
        body.textContent = it.text;
        card.appendChild(body);

        if (sm.note) {
          var why = document.createElement('p');
          why.className = 'card-why';
          why.textContent = sm.note[lang] || sm.note.zh;
          card.appendChild(why);
        }

        var det = document.createElement('details');
        det.className = 'card-diff';
        var sum = document.createElement('summary');
        sum.textContent = t('diff.title');
        det.appendChild(sum);
        if (it.changes && it.changes.length) {
          var ul = document.createElement('ul');
          for (var c = 0; c < it.changes.length; c++) {
            var li = document.createElement('li');
            li.innerHTML = '<b>' + esc(it.changes[c].what) + '</b>' + esc(it.changes[c].why);
            ul.appendChild(li);
          }
          det.appendChild(ul);
        }
        card.appendChild(det);

        if (it.facts && it.facts.length) {
          var fd = document.createElement('details');
          fd.className = 'card-facts';
          var fs = document.createElement('summary');
          fs.textContent = t('facts.title') + ' · ' + it.facts.length;
          fd.appendChild(fs);
          var ful = document.createElement('ul');
          for (var f = 0; f < it.facts.length; f++) {
            var fli = document.createElement('li');
            fli.innerHTML = '<q>' + esc(it.facts[f].quote) + '</q>';
            ful.appendChild(fli);
          }
          fd.appendChild(ful);
          card.appendChild(fd);
        } else {
          var fnone = document.createElement('p');
          fnone.className = 'card-facts-none';
          fnone.textContent = t('facts.none');
          card.appendChild(fnone);
        }

        if (it.selfClaim) {
          var warn = document.createElement('p');
          warn.className = 'card-warn';
          warn.textContent = t('note.selfclaim');
          card.appendChild(warn);
        }

        var btn = document.createElement('button');
        btn.className = 'btn btn-pick';
        btn.type = 'button';
        btn.textContent = t('btn.pick');
        btn.addEventListener('click', function () { pick(idx); });
        card.appendChild(btn);

        box.appendChild(card);
      })(items[i], i);
    }
  }

  /* ---------- 主流程 ---------- */
  function setGoBusy(busy, label) {
    var b = $('goBtn');
    b.disabled = busy;
    b.textContent = busy ? t('busy.generating') : (label || t('s1.go'));
  }

  function startGenerate() {
    if (state.busy) return;
    genStart = Date.now();          /* 一次生成从一开始就计时，跨 GET/POST/纠正重问共用一份预算 */
    var profile = String($('profile').value || '').replace(/\r/g, '').trim();
    state.profile = profile;
    state.removedCount = 0;
    state.items = [];
    $('errorBox').hidden = true;
    showBanner(null);

    if (tooShort(profile)) {
      $('shortHint').hidden = false;
      $('shortHint').textContent = t('err.tooShort');
      $('profile').focus();
      return;
    }
    $('shortHint').hidden = true;

    state.busy = true;
    setGoBusy(true);
    setScreen(2);
    $('cards').innerHTML = '<p class="skeleton">' + esc(t('busy.generating')) + '</p>';

    /* 点了以后不能干等：8 秒说一句「还在写」，20 秒说一句「今天有点慢」。
       只改这句提示，不打断请求；请求回来或超时收口时会被覆盖/清掉。 */
    var genId = (state.genId = (state.genId || 0) + 1);
    function slowHint(ms, key) {
      setTimeout(function () {
        if (!state.busy || state.genId !== genId) return;
        /* 正在按服务给的秒数倒计时时，别拿「还在写」把倒计时盖掉 */
        if (state.waiting > 0) return;
        var sk = document.querySelector('#cards .skeleton');
        if (sk) sk.textContent = t(key);
      }, ms);
    }
    slowHint(8000, 'busy.slow');
    slowHint(20000, 'busy.slower');

    fetchWithFactCheck(profile, state.target).then(function (r) {
      /* 限流不是"结束"：这次点击还在进行中，按钮必须保持禁用，
         交给 waitThenRetry 管这一次的倒计时和重试 */
      if (!r.ok && r.kind === 'ratelimit') { waitThenRetry(r.wait || 0, genId); return; }
      state.busy = false;
      setGoBusy(false);
      state.waiting = 0;

      if (r.ok) {
        state.items = r.items;
        state.source = 'live';
        var removed = 0;
        for (var i = 0; i < r.items.length; i++) removed += (r.items[i].dropped || []).length;
        state.removedCount = removed;
        showBanner(null);
        renderCards(r.items, 'live', null);
        return;
      }
      /* 模型两次都没守住三档风格：这不是服务挂了，别让页面说假话 */
      if (r.kind === 'shape') { fallbackPreset('shape'); return; }
      /* 引了资料里没有的原话：也不是服务挂了 */
      if (r.kind === 'fabricated') { fallbackPreset('fabricated'); return; }
      /* 接口连得上但不返回：等到上限，别再说成「连不上」 */
      if (r.kind === 'timeout') { fallbackPreset('slow'); return; }
      fallbackPreset('preset');
    });
  }

  function fallbackPreset(bannerKind) {
    var isQuota = (bannerKind === 'quota');
    state.source = 'preset';
    var rec = pickPresetRecord();
    /* 预录是拿别人资料跑的，资料对不上就绝不冒充「给你的结果」 */
    var sameProfile = !!(rec && norm(rec.profile) === norm(state.profile));
    /* 横幅措辞要先知道对不对得上，否则会说「下面是按你这段资料跑好的结果」而下面是空的 */
    state.presetRecord = rec;
    if (!sameProfile) {
      /* 没卡：只留错误框一句话。横幅、卡片区都不再复述，同一件事只说一遍 */
      state.items = [];
      showBanner(null);
      $('cards').innerHTML = '';
      $('errorBox').hidden = false;
      if (isQuota) { $('errorTitle').textContent = t('err.quotaTitle'); $('errorBody').textContent = t('err.quotaBody'); return; }
      var k2 = (bannerKind === 'shape') ? 'shape' : (bannerKind === 'fabricated' ? 'fabricated' : (bannerKind === 'slow' ? 'slow' : 'net'));
      if (k2 === 'shape') { $('errorTitle').textContent = t('err.shapeTitle'); $('errorBody').textContent = t('err.shapeBody'); }
      else if (k2 === 'fabricated') { $('errorTitle').textContent = t('err.factsTitle'); $('errorBody').textContent = t('err.factsBody'); }
      else if (k2 === 'slow') { $('errorTitle').textContent = t('err.slowTitle'); $('errorBody').textContent = t('err.slowBody'); }
      else { $('errorTitle').textContent = t('err.title'); $('errorBody').textContent = t('err.netNoCards'); }
      return;
    }
    /* 有卡：横幅已经说清是预录还是限流，错误框不再弹（限流在这里尤其多余，重试早就走完了） */
    state.bannerNoMatch = false;
    showBanner(bannerKind);
    state.items = presetItems();
    renderCards(state.items, 'preset', state.presetRecord);
    var showErr = (bannerKind === 'preset' || bannerKind === 'shape' || bannerKind === 'fabricated' || bannerKind === 'slow');
    $('errorBox').hidden = !showErr;
    if (showErr) {
      var key = (bannerKind === 'shape') ? 'shape' : (bannerKind === 'fabricated' ? 'fabricated' : (bannerKind === 'slow' ? 'slow' : 'net'));
      if (key === 'shape') { $('errorTitle').textContent = t('err.shapeTitle'); $('errorBody').textContent = t('err.shapeBody'); }
      else if (key === 'fabricated') { $('errorTitle').textContent = t('err.factsTitle'); $('errorBody').textContent = t('err.factsBody'); }
      else if (key === 'slow') { $('errorTitle').textContent = t('err.slowTitle'); $('errorBody').textContent = t('err.slowBody'); }
      else { $('errorTitle').textContent = t('err.title'); $('errorBody').textContent = t('err.body'); }
    }
  }

  /* 402/429：按服务给的秒数倒计时，到点重试一次；仍不行退预录并写明额度用完 */
  function waitThenRetry(seconds, genId) {
    var n = Math.max(1, Math.min(90, Number(seconds) || 20));
    /* 一次点击只允许一条倒计时：新的一条开始，旧的下一拍自己退出，
       否则两条链同时对同一个显示值做减法，数字会以两倍速度掉 */
    var wid = (state.waitId = (state.waitId || 0) + 1);
    var left = n;
    state.waiting = left;
    /* 倒计时期间这是"这次点击还在进行中"，按钮必须禁用；用户可以点返回，但不能连点再发一遍 */
    state.busy = true;
    setGoBusy(true);
    setScreen(2);
    function tick() {
      if (state.waitId !== wid) return;             /* 旧链作废：不再改屏幕，也不再发请求 */
      if (genId && state.genId !== genId) return;   /* 这次点击已被放弃（换了资料重新来过） */
      if (left <= 0) {
        state.waiting = 0;
        /* 倒计时走完，把「还要等 N 秒」换成「正在写…」，别停在最后一秒上 */
        var sk0 = document.querySelector('#cards .skeleton');
        if (sk0) sk0.textContent = t('busy.generating');
        /* 限流等待是服务端明确要求的「过一会儿再来」，不是没响应：
           倒计时结束、真正重试的那一刻重新起算总预算，别把等的这几十秒算进去 */
        genStart = Date.now();
        /* 重试这一跳也挂递进提示：倒计时结束后最多还要等 30 秒，
           页面上不能一直停在「正在写…」。用同一套 wid/genId 校验，旧链不许盖新页面 */
        function retryHint(ms, key) {
          setTimeout(function () {
            if (state.waitId !== wid) return;
            if (genId && state.genId !== genId) return;
            if (state.waiting > 0) return;
            var sk = document.querySelector('#cards .skeleton');
            if (sk) sk.textContent = t(key);
          }, ms);
        }
        retryHint(8000, 'busy.slow');
        retryHint(20000, 'busy.slower');
        fetchWithFactCheck(state.profile, state.target).then(function (r) {
          if (state.waitId !== wid) return;
          state.busy = false;
          setGoBusy(false);
          if (r.ok) {
            state.items = r.items;
            state.source = 'live';
            var removed = 0;
            for (var i = 0; i < r.items.length; i++) removed += (r.items[i].dropped || []).length;
            state.removedCount = removed;
            showBanner(null);
            renderCards(r.items, 'live', null);
            return;
          }
          if (r.kind === 'shape') { fallbackPreset('shape'); return; }
          /* 重试这一跳如果等到上限，实情是「慢」，别再拿限流那句话说事 */
          if (r.kind === 'timeout') { fallbackPreset('slow'); return; }
          /* 重试这一跳连不上/引错原文/格式坏：都不能算「限流」。
             这里必须跟主流程那几条分支对齐，否则「先限流、重试又断网」会被说成额度用完 */
          if (r.kind === 'fabricated') { fallbackPreset('fabricated'); return; }
          if (r.kind === 'network' || r.kind === 'http') { fallbackPreset('preset'); return; }
          fallbackPreset('quota');
        });
        return;
      }
      $('cards').innerHTML = '<p class="skeleton">' + esc(t('busy.wait').replace('{n}', String(left))) + '</p>';
      left--;
      state.waiting = left;
      setTimeout(tick, 1000);
    }
    tick();
  }

  /* ---------- 复制 ---------- */
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
    }
    legacyCopy(text);
    return Promise.resolve();
  }

  function pick(idx) {
    var it = state.items[idx];
    if (!it) return;
    Promise.resolve(copyText(it.text)).then(function () {
      $('finalText').textContent = it.text;
      var why = $('finalWhy');
      why.innerHTML = '';
      if (it.changes && it.changes.length) {
        for (var i = 0; i < it.changes.length; i++) {
          var p = document.createElement('p');
          p.innerHTML = '<b>' + esc(it.changes[i].what) + '</b> ' + esc(it.changes[i].why);
          why.appendChild(p);
        }
      }
      setScreen(3);
    });
  }

  /* ---------- 示例与开关 ---------- */
  function renderSamples() {
    var box = $('samples');
    box.innerHTML = '';
    var lang = window.I18N.get();
    for (var i = 0; i < window.DATA.SAMPLES.length; i++) {
      (function (s) {
        var b = document.createElement('button');
        b.className = 'chip';
        b.type = 'button';
        b.innerHTML = '<b>' + esc(s.name[lang] || s.name.zh) + '</b><span>' + esc(s.label[lang] || s.label.zh) + '</span>';
        b.addEventListener('click', function () {
          $('profile').value = s.profile;
          $('shortHint').hidden = true;
          setTarget(s.target);
          startGenerate();
        });
        box.appendChild(b);
      })(window.DATA.SAMPLES[i]);
    }
  }

  function setTarget(lang) {
    state.target = (lang === 'zh') ? 'zh' : 'en';
    var btns = document.querySelectorAll('[data-target]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-on', btns[i].getAttribute('data-target') === state.target);
    }
  }

  function renderLangSwitch() {
    var btns = document.querySelectorAll('[data-lang]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-on', btns[i].getAttribute('data-lang') === window.I18N.get());
    }
  }

  function wire() {
    $('goBtn').addEventListener('click', startGenerate);
    $('backBtn').addEventListener('click', function () {
      /* 倒计时中按返回 = 放弃这一次：旧倒计时链作废，按钮恢复，允许改资料重新来过 */
      if (state.waiting > 0 || state.busy) {
        state.waitId = (state.waitId || 0) + 1;
        state.genId = (state.genId || 0) + 1;
        state.waiting = 0;
        state.busy = false;
        setGoBusy(false);
      }
      setScreen(1);
    });
    $('retryBtn').addEventListener('click', function () { startGenerate(); });
    $('againBtn').addEventListener('click', function () { setScreen(1); });
    $('copyAllBtn').addEventListener('click', function () {
      var all = state.items.map(function (x) { return x.text; }).join('\n');
      copyText(all);
    });
    var lb = document.querySelectorAll('[data-lang]');
    for (var i = 0; i < lb.length; i++) {
      (function (b) {
        b.addEventListener('click', function () { window.I18N.set(b.getAttribute('data-lang')); });
      })(lb[i]);
    }
    var tb = document.querySelectorAll('[data-target]');
    for (var j = 0; j < tb.length; j++) {
      (function (b) {
        b.addEventListener('click', function () { setTarget(b.getAttribute('data-target')); });
      })(tb[j]);
    }
    var pb = document.querySelector('.prompt-block');
    if (pb) {
      pb.addEventListener('toggle', function () {
        if (!pb.open) return;
        var lg = window.I18N.get();
        var txt = PROMPTS[lg] || PROMPTS.zh;
        $('promptText').textContent = txt;
        $('promptVer').textContent = txt.length + ' ' + t('prompt.len');
      });
    }
  }

  window.APP = {
    onLangChange: function () {
      window.I18N.apply();
      renderSamples();
      renderLangSwitch();
      if (state.bannerKind) showBanner(state.bannerKind);
      if (!$('errorBox').hidden) {
        var bk = state.bannerKind;
        if (bk === 'shape') { $('errorTitle').textContent = t('err.shapeTitle'); $('errorBody').textContent = t('err.shapeBody'); }
        else if (bk === 'fabricated') { $('errorTitle').textContent = t('err.factsTitle'); $('errorBody').textContent = t('err.factsBody'); }
        else if (bk === 'quota') { $('errorTitle').textContent = t('err.quotaTitle'); $('errorBody').textContent = t('err.quotaBody'); }
        else {
          var hasCards = !!(state.items && state.items.length);
          $('errorTitle').textContent = t('err.title');
          $('errorBody').textContent = t(hasCards ? 'err.body' : 'err.netNoCards');
        }
      }
      if (state.items && state.items.length && state.screen === 2) {
        renderCards(state.items, state.source, state.source === 'preset' ? state.presetRecord : null);
      }
      var pb = document.querySelector('.prompt-block');
      if (pb && pb.open) {
        var lg = window.I18N.get();
        var txt = PROMPTS[lg] || PROMPTS.zh;
        $('promptText').textContent = txt;
        $('promptVer').textContent = txt.length + ' ' + t('prompt.len');
      }
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    window.I18N.apply();
    renderLangSwitch();
    renderSamples();
    /* 界面默认中文，输出语言就默认中文；切到 EN 时再跟过去 */
    setTarget('zh');
    wire();
    state.presetRecord = pickPresetRecord();
    showBanner(null);
  });
})();
