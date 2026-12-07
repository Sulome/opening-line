/* 示例资料 + 预录输出。
   预录部分每一项都带 runAt / model / promptVer，页面会显示出来，不许假装是刚生成的。
   records/*.json 是真跑出来的原始返回，原始文件在仓库 records/ 目录下可查。 */
window.DATA = (function () {

  var SAMPLES = [
    {
      id: 's1',
      name: { zh: 'Sam · 上海', en: 'Sam · Shanghai' },
      label: { zh: '产品经理，两只猫', en: 'PM, two cats' },
      target: 'en',
      profile: 'PM by day. Two cats, one named Bean. Based in Shanghai.',
      recordId: 'E2'
    },
    {
      id: 's2',
      name: { zh: '周雨 · 上海', en: 'Yu · Shanghai' },
      label: { zh: '电商产品经理，养猫', en: 'E-commerce PM, cat person' },
      target: 'zh',
      profile: '产品经理，做电商的。喜欢猫，一只叫豆豆。上海。',
      recordId: 'C2'
    },
    {
      id: 's3',
      name: { zh: '晓岚 · 杭州', en: 'Xiaolan · Hangzhou' },
      label: { zh: '纪录片和插花', en: 'Documentaries and flower arranging' },
      target: 'zh',
      profile: '全职妈妈，两个孩子。喜欢看纪录片，最近在学插花。希望认识能聊得来的朋友。',
      recordId: 'C5'
    },
    {
      id: 's4',
      name: { zh: 'Ada · 曼彻斯特', en: 'Ada · Manchester' },
      label: { zh: '纪录片和插花', en: 'Documentaries and flower arranging' },
      target: 'en',
      profile: 'Full-time mom of two. Documentaries and, lately, flower arranging. Here for good conversation.',
      recordId: 'E5'
    }
  ];

  var STYLES = [
    { key: 'tag.style1', style: 'casual', note: { zh: '一句话，不用想第二遍就能发出去。', en: 'One line you can send without reading it twice.' } },
    { key: 'tag.style2', style: 'serious', note: { zh: '接住对方自己写过的那件事，认真但不沉。', en: 'Picks up something they actually wrote — sincere, not heavy.' } },
    { key: 'tag.style3', style: 'question', note: { zh: '落在一个问题上，把话头递回去。', en: 'Lands on a question and hands the next line back to them.' } }
  ];

  /* 预录输出：由 js/records.js 注入，内容来自 records/*.json 的原始返回。 */
  var RECORDS = window.RECORDS || {};

  return { SAMPLES: SAMPLES, STYLES: STYLES, RECORDS: RECORDS };
})();
