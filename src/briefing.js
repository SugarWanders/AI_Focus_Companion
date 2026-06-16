function buildMockBriefing(input) {
  const lowered = input.toLowerCase();
  const hasMeeting = /会议|例会|纪要|联调/.test(input);
  const hasEmail = /邮件|客户|回复|抄送/.test(input);
  const hasDeadline = /截止|提交|ddl|周五|明天|18:00|尽快/i.test(input);
  const hasNotice = /通知|安排|要求|材料/.test(input);
  const hasReport = /统计|数据|报告|工资|收入|调查|指数|同比|环比|国家统计局|政策|解读/.test(input);

  const type = hasMeeting ? '会议纪要' : hasEmail ? '邮件沟通' : hasNotice ? '通知材料' : hasReport ? '数据报告' : '普通文本';
  const urgency = hasDeadline ? '高：文本中出现明确截止或提交要求。' : lowered.includes('asap') ? '高：文本中出现 ASAP。' : '中：建议今天内整理下一步。';

  const points = [];
  if (hasReport) {
    points.push('文本包含数据、口径或趋势信息，适合先提炼核心结论和关键指标。');
    points.push('需要区分事实数据、解释性观点和后续可行动事项。');
    points.push(hasDeadline ? '存在时间要求，建议先完成摘要和关键数值核对。' : '没有明显截止时间，可先整理为可读摘要。');
  } else {
    points.push(`${type}需要先提取责任人、时间点和交付物。`);
    points.push(hasDeadline ? '存在明确时间压力，建议优先确认截止前的最小可交付版本。' : '没有明显截止时间，可先整理为可执行清单。');
    points.push(hasMeeting ? '会议相关内容适合整理成会后行动项。' : '文本可先按摘要、要点、待办拆分处理。');
  }

  const todos = [];
  if (/PPT|路演|汇报|演示/i.test(input)) todos.push('推进路演或汇报材料的第一版。');
  if (/移动端|适配|页面|前端/i.test(input)) todos.push('检查页面适配和前端剩余问题。');
  if (/设计|素材|状态/.test(input)) todos.push('补齐桌宠状态素材或设计交付。');
  if (/测试|演示|流程/.test(input)) todos.push('准备演示流程和测试检查点。');
  if (hasReport) todos.push('整理核心结论、关键指标和可能需要核对的数据口径。');
  if (!todos.length) todos.push('把文本中的事项拆成 2 到 3 个可执行动作。');

  return {
    summary: hasReport
      ? '这段内容主要围绕数据或政策信息展开，建议重点提炼核心结论、关键指标、影响范围和下一步解读方向。'
      : `这段内容主要是关于${type}的事项整理，需要关注时间、交付物和下一步责任。`,
    points,
    todos,
    urgency,
    nextStep: hasReport
      ? '先用 3 到 5 句话概括核心结论，再列出需要进一步核对或跟进的数据点。'
      : hasDeadline
        ? '先确认最近截止项，今天完成最小可交付版本。'
        : '先把待办按优先级排序，再选择一个任务进入专注。'
  };
}

function buildBriefingMessages(input) {
  return [
    {
      role: 'system',
      content: [
        '你是 AI Focus Companion 的 Briefing 助手。',
        '请用中文帮助用户处理长文本，输出必须是严格 JSON，不要使用 Markdown，不要包裹代码块。',
        'JSON 字段必须是：summary, points, todos, urgency, nextStep。',
        'points 和 todos 必须是字符串数组，各 3 到 5 条。',
        '不要编造原文不存在的事实；如果原文没有明确待办，请给出合理的阅读/核对下一步。'
      ].join('\n')
    },
    {
      role: 'user',
      content: `请为下面文本生成 Briefing：\n\n${input}`
    }
  ];
}

function parseAiBriefing(content) {
  const text = String(content || '').trim();
  const jsonText = extractJson(text);
  const parsed = JSON.parse(jsonText);

  return {
    summary: stringOrFallback(parsed.summary, '已生成摘要，但模型返回内容缺少 summary 字段。'),
    points: arrayOrFallback(parsed.points, ['模型返回内容缺少关键要点，请查看原文补充。']),
    todos: arrayOrFallback(parsed.todos, ['模型返回内容缺少待办事项，请查看原文补充。']),
    urgency: stringOrFallback(parsed.urgency, '中：请根据原文时间要求判断。'),
    nextStep: stringOrFallback(parsed.nextStep, '先核对摘要，再选择一个下一步动作。')
  };
}

function extractJson(text) {
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) return fenceMatch[1].trim();

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return text.slice(start, end + 1);
  }
  return text;
}

function stringOrFallback(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function arrayOrFallback(value, fallback) {
  if (!Array.isArray(value)) return fallback;
  const cleaned = value.map((item) => String(item || '').trim()).filter(Boolean);
  return cleaned.length ? cleaned : fallback;
}

module.exports = {
  buildMockBriefing,
  buildBriefingMessages,
  parseAiBriefing
};
