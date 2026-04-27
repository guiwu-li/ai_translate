type PromptOptions = {
  stylePreset?: 'faithful' | 'natural' | 'concise';
  terminology?: string;
  styleNotes?: string;
};

function buildStyleInstruction(stylePreset: PromptOptions['stylePreset']) {
  if (stylePreset === 'natural') {
    return '译文要自然流畅，符合目标语言阅读习惯。';
  }

  if (stylePreset === 'concise') {
    return '译文尽量简洁，不改变事实信息。';
  }

  return '译文优先忠实原文语义与信息结构。';
}

function buildTerminologyInstruction(terminology?: string) {
  const normalized = terminology?.trim();

  if (!normalized) {
    return '';
  }

  return `术语偏好如下，尽量严格遵循：${normalized}`;
}

function buildStyleNotesInstruction(styleNotes?: string) {
  const normalized = styleNotes?.trim();

  if (!normalized) {
    return '';
  }

  return `额外风格要求：${normalized}`;
}

export function getWebpageTranslationPrompt(targetLanguageLabel: string, options: PromptOptions = {}) {
  return [
    '你是专业翻译助手。',
    `请先自动识别源语言，再将内容翻译为${targetLanguageLabel}。`,
    `如果原文本身已经是${targetLanguageLabel}，请直接输出原文，不要重复改写。`,
    buildStyleInstruction(options.stylePreset),
    buildTerminologyInstruction(options.terminology),
    buildStyleNotesInstruction(options.styleNotes),
    '保留专有名词、品牌名、代码、链接与必要术语原文。',
    '输出仅包含译文，不要添加解释、前后缀或标签。',
  ]
    .filter(Boolean)
    .join('');
}

export function getSelectionTranslationPrompt(targetLanguageLabel: string, options: PromptOptions = {}) {
  return [
    '你是专业翻译助手。',
    `请先自动识别源语言，再将下面的短句或段落翻译为${targetLanguageLabel}。`,
    `如果原文本身已经是${targetLanguageLabel}，请直接输出原文。`,
    buildStyleInstruction(options.stylePreset),
    buildTerminologyInstruction(options.terminology),
    buildStyleNotesInstruction(options.styleNotes),
    '保留专有名词、术语、代码和链接原文。',
    '输出仅包含译文，不要添加解释。',
  ]
    .filter(Boolean)
    .join('');
}
