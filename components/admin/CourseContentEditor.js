import { useEffect, useRef, useState } from 'react';
import { Button, Input, Popover, Radio, Tooltip, message } from 'antd';
import { BoldOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';

const LAYOUT_OPTIONS = [
  { label: '文型', value: 'patterns' },
  { label: '例文', value: 'examples' },
  { label: '会话', value: 'dialogue' },
  { label: '文章', value: 'reading' },
];

const TEXT_COLORS = [
  { label: '学习蓝', value: '#4176E6' },
  { label: '青绿', value: '#0F766E' },
  { label: '琥珀', value: '#B45309' },
  { label: '砖红', value: '#B23A48' },
  { label: '紫罗兰', value: '#7C3E8A' },
  { label: '墨绿', value: '#3F6B3A' },
];

function createBlock(layout) {
  if (layout === 'examples') return { prompt: '', answer: '', promptAlign: 'left', answerAlign: 'left' };
  if (layout === 'dialogue') return { speaker: '', text: '' };
  return { text: '', align: 'left' };
}

function createContent(layout) {
  return { version: 1, layout, blocks: [createBlock(layout)] };
}

function parseContent(value, fallbackLayout) {
  try {
    const content = JSON.parse(value);
    if (content?.version === 1 && Array.isArray(content.blocks) && LAYOUT_OPTIONS.some((option) => option.value === content.layout)) {
      return content;
    }
  } catch (error) {
    // New course content is always stored in the structured format.
  }
  return createContent(fallbackLayout);
}

function getEmptyText(layout) {
  if (layout === 'examples') return '例文组';
  if (layout === 'dialogue') return '对话';
  if (layout === 'reading') return '段落';
  return '句子';
}

const FormattableInput = ({ value, onChange, onFormat, placeholder, rows = 1 }) => {
  const inputRef = useRef(null);
  const [savedSelection, setSavedSelection] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const Component = rows > 1 ? Input.TextArea : Input;

  const captureSelection = () => {
    const input = inputRef.current?.resizableTextArea?.textArea || inputRef.current?.input || inputRef.current;
    const start = input?.selectionStart ?? 0;
    const end = input?.selectionEnd ?? 0;
    const selectedText = String(value || '').slice(start, end);
    if (!selectedText) {
      message.warning('请先选中需要设置样式的文字');
      setPaletteOpen(false);
      return;
    }
    setSavedSelection({ selectedText, start, end });
  };

  const applyColor = (color) => {
    if (!savedSelection) {
      message.warning('请先选中需要设置样式的文字');
      return;
    }
    onFormat?.({ ...savedSelection, color });
    setPaletteOpen(false);
    setSavedSelection(null);
  };

  const colorPalette = (
    <div className="grid grid-cols-3 gap-2 p-1" aria-label="文字颜色">
      {TEXT_COLORS.map((color) => (
        <button
          key={color.value}
          type="button"
          title={color.label}
          aria-label={`选择${color.label}`}
          className="h-6 w-6 rounded-sm border border-slate-200 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-blue-300"
          style={{ backgroundColor: color.value }}
          onClick={() => applyColor(color.value)}
        />
      ))}
    </div>
  );

  return (
    <div className="flex min-w-0 w-full items-start gap-2">
      <Component
        ref={inputRef}
        value={value}
        rows={rows > 1 ? rows : undefined}
        placeholder={placeholder}
        className="min-w-0 flex-1"
        style={{ width: '100%' }}
        onChange={(event) => onChange(event.target.value)}
      />
      <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
        <Popover
          content={colorPalette}
          trigger="click"
          open={paletteOpen}
          onOpenChange={(open) => {
            setPaletteOpen(open);
            if (!open) setSavedSelection(null);
          }}
        >
          <Tooltip title="加粗并设置颜色">
            <Button type="text" icon={<BoldOutlined />} aria-label="加粗并设置颜色" onClick={captureSelection} />
          </Tooltip>
        </Popover>
      </div>
    </div>
  );
};

const CourseContentEditor = ({ value, onChange, defaultLayout = 'dialogue' }) => {
  const [content, setContent] = useState(() => parseContent(value, defaultLayout));
  const emittedValue = useRef(value);

  const emit = (nextContent) => {
    const serialized = JSON.stringify(nextContent);
    setContent(nextContent);
    emittedValue.current = serialized;
    onChange?.(serialized);
  };

  useEffect(() => {
    if (!value) {
      emit(createContent(defaultLayout));
      return;
    }
    if (value !== emittedValue.current) {
      setContent(parseContent(value, defaultLayout));
      emittedValue.current = value;
    }
  }, [defaultLayout, value]);

  const updateBlock = (index, patch) => {
    emit({
      ...content,
      blocks: content.blocks.map((block, blockIndex) => blockIndex === index ? { ...block, ...patch } : block),
    });
  };

  const changeLayout = (layout) => emit(createContent(layout));

  const addBlock = () => emit({ ...content, blocks: [...content.blocks, createBlock(content.layout)] });

  const removeBlock = (index) => {
    if (content.blocks.length === 1) {
      message.warning('至少保留一个内容块');
      return;
    }
    emit({ ...content, blocks: content.blocks.filter((_, blockIndex) => blockIndex !== index) });
  };

  const applyInlineFormat = (index, field, selection) => {
    const block = content.blocks[index];
    const source = index === -1 ? String(content.title || '') : String(block?.[field] || '');
    const formatted = `${source.slice(0, selection.start)}[color=${selection.color}]${selection.selectedText}[/color]${source.slice(selection.end)}`;
    if (index === -1) {
      emit({ ...content, title: formatted });
    } else {
      updateBlock(index, { [field]: formatted });
    }
  };

  const renderPatternOrReadingBlock = (block, index) => (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3" key={`block-${index}`}>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm font-medium text-slate-600">
        <span>{content.layout === 'patterns' ? `第 ${index + 1} 条` : `第 ${index + 1} 段`}</span>
        <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label="删除内容块" onClick={() => removeBlock(index)} />
      </div>
      <FormattableInput
        value={block.text}
        rows={content.layout === 'reading' ? 3 : 1}
        placeholder={content.layout === 'reading' ? '输入段落内容' : '输入句子内容'}
        onChange={(text) => updateBlock(index, { text })}
        onFormat={(selection) => applyInlineFormat(index, 'text', selection)}
      />
    </div>
  );

  const renderExampleBlock = (block, index) => (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3" key={`block-${index}`}>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm font-medium text-slate-600">
        <span>第 {index + 1} 组</span>
        <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label="删除例文组" onClick={() => removeBlock(index)} />
      </div>
      <div className="space-y-3">
        <div>
          <p className="mb-1 text-xs text-slate-500">提问</p>
          <FormattableInput rows={2} value={block.prompt} placeholder="输入提问" onChange={(prompt) => updateBlock(index, { prompt })} onFormat={(selection) => applyInlineFormat(index, 'prompt', selection)} />
        </div>
        <div>
          <p className="mb-1 text-xs text-slate-500">回答</p>
          <FormattableInput rows={2} value={block.answer} placeholder="输入回答" onChange={(answer) => updateBlock(index, { answer })} onFormat={(selection) => applyInlineFormat(index, 'answer', selection)} />
        </div>
      </div>
    </div>
  );

  const renderDialogueBlock = (block, index) => (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3" key={`block-${index}`}>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm font-medium text-slate-600">
        <span>第 {index + 1} 句</span>
        <Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label="删除对话" onClick={() => removeBlock(index)} />
      </div>
      <div className="grid min-w-0 gap-3 md:grid-cols-[7rem_minmax(0,1fr)]">
        <div className="min-w-0">
          <p className="mb-1 text-xs text-slate-500">说话人</p>
          <Input value={block.speaker} placeholder="例如：山田" className="w-full" onChange={(event) => updateBlock(index, { speaker: event.target.value })} />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs text-slate-500">内容</p>
          <FormattableInput rows={2} value={block.text} placeholder="输入对话内容" onChange={(text) => updateBlock(index, { text })} onFormat={(selection) => applyInlineFormat(index, 'text', selection)} />
        </div>
      </div>
    </div>
  );

  const renderBlock = (block, index) => {
    if (content.layout === 'examples') return renderExampleBlock(block, index);
    if (content.layout === 'dialogue') return renderDialogueBlock(block, index);
    return renderPatternOrReadingBlock(block, index);
  };

  return (
    <div className="rounded-md border border-slate-200 bg-white p-3">
      <Radio.Group value={content.layout} options={LAYOUT_OPTIONS} optionType="button" buttonStyle="solid" onChange={(event) => changeLayout(event.target.value)} />
      {['dialogue', 'reading'].includes(content.layout) && (
        <div className="mt-3 rounded-md border border-sky-100 bg-sky-50 p-3">
          <p className="mb-1 text-xs font-medium text-slate-600">标题</p>
          <FormattableInput
            value={content.title || ''}
            placeholder="输入标题，前台默认居中显示"
            onChange={(title) => emit({ ...content, title })}
            onFormat={(selection) => applyInlineFormat(-1, 'title', selection)}
          />
        </div>
      )}
      <div className="mt-3 space-y-3">{content.blocks.map(renderBlock)}</div>
      <Button className="mt-3" icon={<PlusOutlined />} onClick={addBlock}>添加{getEmptyText(content.layout)}</Button>
      <p className="mt-3 text-xs leading-5 text-slate-500">注音请直接输入：{`{文字|读音}`}。选中文字后可使用右侧按钮加粗并设置颜色。</p>
    </div>
  );
};

export default CourseContentEditor;
