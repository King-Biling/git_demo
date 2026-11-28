(function (root, factory) {
  'use strict';
  const value = factory();
  if (typeof module === 'object' && module.exports) module.exports = value;
  else {
    root.M = root.M || {};
    root.M.AI_PROVIDERS = value;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const providers = [
    {
      id: 'doubao',
      name: '豆包',
      company: '火山方舟',
      mark: '豆',
      color: '#2f6df6',
      night: '#7fa6ff',
      soft: '#eaf1ff',
      defaultModel: 'doubao-seed-2-0-lite-260428',
      models: ['doubao-seed-2-0-lite-260428'],
      endpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
      consoleUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
      note: '模型可填火山方舟的模型 ID，或控制台里的接入点 ID（ep-...）。'
    },
    {
      id: 'deepseek',
      name: 'DeepSeek',
      company: '深度求索',
      mark: 'D',
      color: '#5b5bd6',
      night: '#a7a4ff',
      soft: '#ececff',
      defaultModel: 'deepseek-flash',
      models: ['deepseek-flash', 'deepseek-v4-pro'],
      endpoint: 'https://api.deepseek.com/chat/completions',
      consoleUrl: 'https://platform.deepseek.com/api_keys',
      note: '适合日常回顾与长文分析；深度思考模型回复会慢一些。'
    },
    {
      id: 'kimi',
      name: 'Kimi',
      company: '月之暗面',
      mark: 'K',
      color: '#1d1c1a',
      night: '#d8cdb9',
      soft: '#f0eee9',
      defaultModel: 'kimi-k3.1-pro',
      models: ['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed'],
      endpoint: 'https://api.moonshot.cn/v1/chat/completions',
      consoleUrl: 'https://platform.moonshot.cn/console/api-keys',
      note: '长上下文模型适合一次读完整周的记录。'
    },
    {
      id: 'qwen',
      region: '北京',
      name: '通义千问',
      company: '阿里云百炼',
      mark: 'Q',
      color: '#9b5de5',
      night: '#c9a4ff',
      soft: '#f4ecff',
      defaultModel: 'qwen-plus',
      models: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
      endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      consoleUrl: 'https://bailian.console.aliyun.com/?apiKey=1',
      note: '百炼控制台创建的 API Key，兼容 OpenAI 格式。'
    }
  ];

  const qwen = providers.find((info) => info.id === 'qwen');
  for (const [id, region, host] of [
    ['qwen-sg', '新加坡', 'dashscope-intl.aliyuncs.com'],
    ['qwen-us', '美国弗吉尼亚', 'dashscope-us.aliyuncs.com'],
    ['qwen-hk', '中国香港', 'cn-hongkong.dashscope.aliyuncs.com']
  ]) {
    providers.push({ ...qwen, id, region, family: qwen.id, endpoint: `https://${host}/compatible-mode/v1/chat/completions` });
  }
  for (const info of providers) {
    info.resolveModel = (model) => {
      if (info.id === 'deepseek' && ['deepseek-chat', 'deepseek-reasoner'].includes(model)) return info.defaultModel;
      return model || info.defaultModel;
    };
  }
  return providers;
});
