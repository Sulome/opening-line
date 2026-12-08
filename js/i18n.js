/* 界面语言字典。界面语言 ≠ 输出语言：这里的 key 只换界面上的字，不碰输出语言。 */
window.I18N = (function () {
  var DICT = {
    zh: {
      "app.title": "开场白助手",
      "app.brand": "开场白助手",
      "ui.lang": "界面语言",
      "nav.prd": "这份产品是怎么想的",

      "s1.title": "对方是谁",
      "s1.hint": "把他主页上的自我介绍粘进来，或者直接挑一个下面的例子。",
      "s1.ph": "例如：产品经理，做电商的。喜欢猫，一只叫豆豆。上海。",
      "s1.target": "开场白写成哪种语言",
      "s1.samples": "挑个例子试试",
      "s1.go": "写三条开场白",

      "s2.title": "挑一条发出去",
      "s2.back": "换个人",
      "s2.copyAll": "三条都复制",

      "s3.title": "复制好了，去发吧",
      "s3.whyTitle": "这条是按什么写的",
      "s3.again": "再来一次",

      "err.title": "现在连不上模型",
      "err.body": "生成服务这会儿没通。下面的例子里还能看到之前跑好的几条。",
      "err.netNoCards": "生成服务这会儿没通。这次没有能直接给你的现成结果，过一会儿再点一次生成。",
      "err.slowTitle": "这次等太久了",
      "err.slowBody": "接口连得上，就是一直不返回，等到上限我先收了。再点一次生成试试；资料不用改。",
      "err.shapeTitle": "这次没按三种风格给",
      "err.shapeBody": "模型这次没守住「轻松、认真、提问」三种风格。再点一次生成就行，不用改资料。",
      "err.factsTitle": "这次有一条不能发",
      "err.factsBody": "模型写的内容里，有一句在对方资料里找不到依据：要么替你编了一段经历，要么引的原话对不上。发出去就是替你说假话。再点一次生成就行。",
      "err.quotaTitle": "免费接口叫先等一会儿",
      "err.quotaBody": "这个免费接口每 45 秒才能用一次。刚才等过一轮、也重试过，还是没拿到结果。过一会儿再点生成就行。",

      "foot.notice": "个人作品演示页。示例里的开场白跑完后原样存着，标了模型。",

      "tag.style1": "轻松一句",
      "tag.style2": "认真一点",
      "tag.style3": "带个问题",
      "meta.live": "刚生成",
      "meta.replay": "之前跑好的",
      "why.lead": "三条不是随便换皮，是三种不同写法：",
      "btn.pick": "用这条",
      "diff.title": "改了什么",
      "busy.generating": "正在写…",
      "busy.slow": "还在写，一般十秒内出来。",
      "busy.slower": "今天这个免费接口有点慢。你可以再等一会儿，或者换一段资料再试。",

      "err.tooShort": "资料太少，给我一句对方写的自我介绍就行。",
      "busy.wait": "还要等 {n} 秒",
      "btn.retry": "再试一次",
      "note.selfclaim": "这句在替你说一件资料里没有的事，发出去前改掉。",
      "banner.preset": "这是预置示例，不是刚生成的。",
      "preset.noMatch": "这次没生成成功，而且你贴的资料我手上没有对应的现成结果，所以不拿别人的示例充数。过一会儿再点一次生成。",
      "banner.quota": "这个免费接口每 45 秒才能用一次，这次没赶上。下面是按你这段资料之前跑好的结果。",
      "banner.quotaNoMatch": "这个免费接口每 45 秒才能用一次，这次没赶上。",
      "facts.title": "用到的事实",
      "facts.missing": "资料里找不到这句",
      "facts.none": "这条没有引用资料里的原话，说的是自己的话。",
      "prompt.open": "看实际发给模型的话",
      "prompt.len": "字"
    },
    en: {
      "app.title": "Opening Line Helper",
      "app.brand": "Opening Line Helper",
      "ui.lang": "Language",
      "nav.prd": "How this was built",

      "s1.title": "Who are you writing to?",
      "s1.hint": "Paste their bio, or start with one of the examples below.",
      "s1.ph": "e.g. PM by day. Two cats, one named Bean. Based in Shanghai.",
      "s1.target": "Openers in",
      "s1.samples": "Try an example",
      "s1.go": "Write three openers",

      "s2.title": "Pick one and send it",
      "s2.back": "Someone else",
      "s2.copyAll": "Copy all three",

      "s3.title": "Copied. Go send it.",
      "s3.whyTitle": "What this one is doing",
      "s3.again": "One more time",

      "err.title": "Can't reach the model right now",
      "err.body": "The generation service is down. The examples below still have a few runs from earlier.",
      "err.netNoCards": "The generation service is down, and I have nothing ready for this profile. Try generating again in a moment.",
      "err.slowTitle": "That took too long",
      "err.slowBody": "The endpoint answers, it just never came back. I stopped at the time limit. Tap generate once more — nothing to change.",
      "err.shapeTitle": "The model didn't keep the three styles",
      "err.shapeBody": "This run didn't give one casual, one serious and one question line. Tap generate once more — nothing to change.",
      "err.factsTitle": "One line can't be sent",
      "err.factsBody": "One line isn't backed by what you pasted — either it invents an experience for you, or a quote doesn't match the text. Sending it would put words in your mouth. Tap generate once more.",
      "err.quotaTitle": "The free service asked us to wait",
      "err.quotaBody": "This free endpoint allows one request every 45 seconds. I waited out the countdown and retried once, and still got nothing back. Generate again in a moment.",

      "foot.notice": "A personal-project demo. The sample openers were saved as they came out, stamped with the model.",

      "tag.style1": "Light and easy",
      "tag.style2": "A little more sincere",
      "tag.style3": "Ends on a question",
      "meta.live": "just written",
      "meta.replay": "from an earlier run",
      "why.lead": "Three different approaches, not three rewrites of one:",
      "btn.pick": "Use this one",
      "diff.title": "What changed",
      "busy.generating": "Writing…",
      "busy.slow": "Still writing — usually under ten seconds.",
      "busy.slower": "The free service is slow today. You can wait a bit longer, or try again with a different profile.",

      "err.tooShort": "Not much to go on. Paste a line or two of their bio.",
      "busy.wait": "{n}s to go",
      "btn.retry": "Try once more",
      "note.selfclaim": "This line claims something about you that is not in the profile. Fix it before sending.",
      "banner.preset": "A saved example, not something just generated.",
      "preset.noMatch": "Generation failed, and I have no earlier result for this exact profile — so I won't show you someone else's. Try generating again in a moment.",
      "banner.quota": "This free endpoint only allows one request every 45 seconds, and this one hit that limit. The cards below are earlier runs made from this same profile.",
      "banner.quotaNoMatch": "This free endpoint only allows one request every 45 seconds, and this one hit that limit.",
      "facts.title": "What it drew on",
      "facts.missing": "not found in the profile",
      "facts.none": "No line from the profile is quoted here — this one says something of its own.",
      "prompt.open": "See what actually goes to the model",
      "prompt.len": "chars"
    }
  };

  var KEY = 'olh.lang';
  var lang = 'zh';
  try { var s = localStorage.getItem(KEY); if (s === 'zh' || s === 'en') lang = s; } catch (e) {}

  function t(k) {
    var d = DICT[lang] || DICT.zh;
    return (k in d) ? d[k] : (DICT.zh[k] || k);
  }

  function apply() {
    document.documentElement.lang = (lang === 'zh') ? 'zh-CN' : 'en';
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-i18n');
      if (k) nodes[i].textContent = t(k);
    }
    var phs = document.querySelectorAll('[data-i18n-ph]');
    for (var j = 0; j < phs.length; j++) {
      var p = phs[j].getAttribute('data-i18n-ph');
      if (p) phs[j].setAttribute('placeholder', t(p));
    }
  }

  function set(next) {
    lang = (next === 'en') ? 'en' : 'zh';
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    apply();
    if (window.APP && window.APP.onLangChange) window.APP.onLangChange();
  }

  return {
    t: t, apply: apply, set: set,
    get: function () { return lang; }
  };
})();
