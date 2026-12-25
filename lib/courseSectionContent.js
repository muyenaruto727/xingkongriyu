function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseInlineMarkup(text) {
  const source = String(text ?? '');
  let html = '';
  let index = 0;

  while (index < source.length) {
    const emphasisStart = source.indexOf('**', index);
    const boldStart = source.indexOf('[bold]', index);
    const inlineEmphasisStart = source.indexOf('[em]', index);
    const rest = source.slice(index);
    const colorMatch = /\[color=(#[0-9a-fA-F]{6})\]/.exec(rest);
    const colorStart = colorMatch ? index + colorMatch.index : -1;
    const bracketRubyMatch = /([\p{Script=Han}々〆ヶ]+)\[([^\]]+)\]/u.exec(rest);
    const explicitRubyMatch = /\{([^{}|]+)\|([^{}|]+)\}/u.exec(rest);
    const rubyMatches = [
      bracketRubyMatch && {
        type: 'bracket',
        match: bracketRubyMatch,
        start: index + bracketRubyMatch.index,
      },
      explicitRubyMatch && {
        type: 'explicit',
        match: explicitRubyMatch,
        start: index + explicitRubyMatch.index,
      },
    ].filter(Boolean);
    const rubyCandidate = rubyMatches.sort((a, b) => a.start - b.start)[0];
    const rubyStart = rubyCandidate ? rubyCandidate.start : -1;

    const candidates = [emphasisStart, boldStart, inlineEmphasisStart, colorStart, rubyStart].filter((item) => item >= 0);
    if (candidates.length === 0) {
      html += escapeHtml(source.slice(index));
      break;
    }

    const nextIndex = Math.min(...candidates);
    html += escapeHtml(source.slice(index, nextIndex));

    if (nextIndex === emphasisStart) {
      const emphasisEnd = source.indexOf('**', emphasisStart + 2);
      if (emphasisEnd === -1) {
        html += escapeHtml(source.slice(emphasisStart));
        break;
      }
      const emphasized = parseInlineMarkup(source.slice(emphasisStart + 2, emphasisEnd));
      html += `<span class="course-section-emphasis">${emphasized}</span>`;
      index = emphasisEnd + 2;
      continue;
    }

    if (nextIndex === boldStart) {
      const boldEnd = source.indexOf('[/bold]', boldStart + 6);
      if (boldEnd === -1) {
        html += escapeHtml(source.slice(boldStart));
        break;
      }
      html += `<strong>${parseInlineMarkup(source.slice(boldStart + 6, boldEnd))}</strong>`;
      index = boldEnd + 7;
      continue;
    }

    if (nextIndex === inlineEmphasisStart) {
      const emphasisEnd = source.indexOf('[/em]', inlineEmphasisStart + 4);
      if (emphasisEnd === -1) {
        html += escapeHtml(source.slice(inlineEmphasisStart));
        break;
      }
      html += `<span class="course-section-emphasis">${parseInlineMarkup(source.slice(inlineEmphasisStart + 4, emphasisEnd))}</span>`;
      index = emphasisEnd + 5;
      continue;
    }

    if (nextIndex === colorStart) {
      const colorEnd = source.indexOf('[/color]', colorStart + colorMatch[0].length);
      if (colorEnd === -1) {
        html += escapeHtml(source.slice(colorStart));
        break;
      }
      const colored = parseInlineMarkup(source.slice(colorStart + colorMatch[0].length, colorEnd));
      html += `<strong class="course-section-colored-text" style="--course-section-color:${escapeHtml(colorMatch[1])}">${colored}</strong>`;
      index = colorEnd + 8;
      continue;
    }

    const rubyTextIndex = rubyCandidate.type === 'explicit' ? 1 : 1;
    const rubyReadingIndex = rubyCandidate.type === 'explicit' ? 2 : 2;
    html += `<ruby>${escapeHtml(rubyCandidate.match[rubyTextIndex])}<rt>${escapeHtml(rubyCandidate.match[rubyReadingIndex])}</rt></ruby>`;
    index = rubyStart + rubyCandidate.match[0].length;
  }

  return html;
}

function parseLineLayout(line) {
  const centeredLine = /^\[center\]([\s\S]*)\[\/center\]$/i.exec(line);
  if (!centeredLine) {
    return { content: line, className: '' };
  }

  return { content: centeredLine[1].trim(), className: ' class="course-text-center"' };
}

function splitDialogueLine(line) {
  const match = /^(.{1,16}?)([:：])\s*(.+)$/u.exec(line);
  if (!match) return null;

  return {
    speaker: match[1].trim(),
    colon: match[2],
    text: match[3].trim(),
  };
}

function renderAnnotatedTextToHtml(text, { firstLineAsTitle = false } = {}) {
  const lines = String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines
    .map((line, index) => {
      const layout = parseLineLayout(line);
      const dialogue = splitDialogueLine(layout.content);
      if (!dialogue) {
        const classNames = [
          firstLineAsTitle && index === 0 ? 'course-reading-title' : '',
          layout.className ? 'course-text-center' : '',
        ].filter(Boolean).join(' ');
        const className = classNames ? ` class="${classNames}"` : '';
        return `<p${className}>${parseInlineMarkup(layout.content)}</p>`;
      }

      return [
        '<div class="course-dialogue-line">',
        `<span class="course-dialogue-speaker">${parseInlineMarkup(dialogue.speaker)}</span>`,
        `<span class="course-dialogue-colon">${escapeHtml(dialogue.colon)}</span>`,
        `<span class="course-dialogue-text">${parseInlineMarkup(dialogue.text)}</span>`,
        '</div>',
      ].join('');
    })
    .join('');
}

const STRUCTURED_LAYOUTS = new Set(['patterns', 'examples', 'dialogue', 'reading']);

function parseStructuredCourseContent(value) {
  if (typeof value !== 'string') return null;

  try {
    const content = JSON.parse(value);
    if (
      content
      && content.version === 1
      && STRUCTURED_LAYOUTS.has(content.layout)
      && Array.isArray(content.blocks)
    ) {
      return content;
    }
  } catch (error) {
    return null;
  }

  return null;
}

function renderStructuredLine(line, className = '') {
  const text = String(line?.text || '').trim();
  if (!text) return '';

  const alignClass = line.align === 'center' ? ' course-text-center' : '';
  return `<p class="${className}${alignClass}">${parseInlineMarkup(text)}</p>`;
}

function isNonEmptyStructuredBlock(layout, block = {}) {
  if (layout === 'examples') {
    return Boolean(String(block.prompt || '').trim() || String(block.answer || '').trim());
  }

  if (layout === 'dialogue') {
    return Boolean(String(block.speaker || '').trim() || String(block.text || '').trim());
  }

  return Boolean(String(block.text || '').trim());
}

function getStructuredCourseBlocks(content) {
  if (!content || !Array.isArray(content.blocks)) return [];

  return content.blocks.filter((block) => isNonEmptyStructuredBlock(content.layout, block));
}

function renderStructuredBlockToHtml(content, block, index) {
  if (content.layout === 'patterns') {
    const line = renderStructuredLine(block, 'course-learning-pattern-text');
    return line
      ? `<section class="course-learning-block course-learning-pattern"><span class="course-learning-index">${index + 1}.</span>${line}</section>`
      : '';
  }

  if (content.layout === 'examples') {
    const prompt = renderStructuredLine({ text: block.prompt, align: block.promptAlign, tone: block.promptTone }, 'course-learning-example-prompt');
    const answer = renderStructuredLine({ text: block.answer, align: block.answerAlign, tone: block.answerTone }, 'course-learning-example-answer');
    return prompt || answer
      ? `<section class="course-learning-block course-learning-example"><div class="course-learning-example-question"><span class="course-learning-example-index">${index + 1}.</span>${prompt}</div>${answer}</section>`
      : '';
  }

  if (content.layout === 'dialogue') {
    const speaker = String(block.speaker || '').trim();
    const text = String(block.text || '').trim();
    if (!text) return '';
    if (!speaker) return renderStructuredLine(block, 'course-learning-dialogue-narration');
    return `<section class="course-dialogue-line"><span class="course-dialogue-speaker">${parseInlineMarkup(speaker)}</span><span class="course-dialogue-colon">：</span><span class="course-dialogue-text">${parseInlineMarkup(text)}</span></section>`;
  }

  return renderStructuredLine(block, 'course-learning-reading-paragraph');
}

function renderStructuredCourseBlockToHtml(content, block, index) {
  if (!content || !block) return '';
  const renderedBlock = renderStructuredBlockToHtml(content, block, index);
  return renderedBlock
    ? `<div class="course-learning-layout course-learning-layout--${content.layout} course-learning-layout--single">${renderedBlock}</div>`
    : '';
}

function renderCourseContentToHtml(value, options = {}) {
  const content = parseStructuredCourseContent(value);
  if (!content) {
    return renderAnnotatedTextToHtml(value, options);
  }

  const blocks = getStructuredCourseBlocks(content)
    .map((block, index) => renderStructuredBlockToHtml(content, block, index))
    .filter(Boolean)
    .join('');

  const title = ['dialogue', 'reading'].includes(content.layout) ? String(content.title || '').trim() : '';
  const titleHtml = title ? `<h1 class="course-learning-title">${parseInlineMarkup(title)}</h1>` : '';
  return `<div class="course-learning-layout course-learning-layout--${content.layout}">${titleHtml}${blocks}</div>`;
}

module.exports = {
  renderAnnotatedTextToHtml,
  parseStructuredCourseContent,
  getStructuredCourseBlocks,
  renderStructuredCourseBlockToHtml,
  renderCourseContentToHtml,
};
