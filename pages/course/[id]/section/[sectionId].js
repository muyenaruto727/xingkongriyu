import { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import Navigation from '../../../../components/layout/Navigation';
import Footer from '../../../../components/layout/Footer';
import LinkedGrammarCard from '../../../../components/course/LinkedGrammarCard';
import { api } from '../../../../lib/api';
import {
  parseStructuredCourseContent,
  renderCourseContentToHtml,
} from '../../../../lib/courseSectionContent';
import { formatVocabularyField } from '../../../../lib/vocabularyOptions';
import { buildLinkedVocabularyDetails } from '../../../../lib/courseLinkedContent';

function parseQuestionOptions(options) {
  if (Array.isArray(options)) return options;

  try {
    const parsed = JSON.parse(options || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function formatQuestionAnswer(question) {
  const options = parseQuestionOptions(question.options);
  const answerIndex = Number.parseInt(question.correct_answer, 10);

  if (Number.isInteger(answerIndex) && options[answerIndex] !== undefined) {
    return `${String.fromCharCode(65 + answerIndex)}. ${options[answerIndex]}`;
  }

  return String(question.correct_answer || '未设置答案');
}

const renderContent = (html) => {
  if (!html) return null;
  const pattern = /<pre[^>]*>\s*<code(?:[^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi;
  const parts = [];
  let last = 0;
  let match;
  while ((match = pattern.exec(html))) {
    if (match.index > last) parts.push(<div key={`html-${last}`} dangerouslySetInnerHTML={{ __html: html.slice(last, match.index) }} />);
    const decoded = match[1]
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
    const isHtml = /<!doctype\s+html|<html[\s>]|<body[\s>]|<head[\s>]/i.test(decoded);
    if (isHtml) {
      parts.push(<iframe key={`frame-${match.index}`} title="HTML代码示例" sandbox="allow-scripts" srcDoc={decoded} className="w-full min-h-[480px] border border-gray-200 rounded-lg bg-white" />);
    } else {
      parts.push(<pre key={`code-${match.index}`} className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-sm text-slate-100"><code>{decoded}</code></pre>);
    }
    last = pattern.lastIndex;
  }
  if (last < html.length) parts.push(<div key={`html-${last}`} dangerouslySetInnerHTML={{ __html: html.slice(last) }} />);
  return parts;
};

const SectionDetail = () => {
  const router = useRouter();
  const { id, sectionId } = router.query;
  const [section, setSection] = useState(null);
  const [course, setCourse] = useState(null);
  const [linkedItems, setLinkedItems] = useState([]);
  const [revealedQuestionIds, setRevealedQuestionIds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (id && sectionId) {
      // 获取小节详情
      const fetchSectionDetail = async () => {
        try {
          setIsLoading(true);
          
          // 获取课程信息
          const courseResponse = await api.getCourseById(id);
          setCourse(courseResponse);
          
          // 获取章节和小节信息
          const chaptersResponse = await api.getChapterList({ courseId: id });
          const allChapters = chaptersResponse || [];
          
          // 遍历所有章节，找到对应的小节
          let foundSection = null;
          for (const chapter of allChapters) {
            if (chapter.sections) {
              const section = chapter.sections.find(s => s.id == sectionId);
              if (section) {
                foundSection = section;
                break;
              }
            }
          }
          
          if (foundSection) {
            setSection(foundSection);
            setRevealedQuestionIds([]);
            const contentType = foundSection.content_type || foundSection.contentType;
            if (contentType === 'vocabulary') {
              const response = await api.getVocabList({
                textbooks: foundSection.textbook || '',
                lessons: foundSection.lesson || '',
                limit: 10000,
              });
              setLinkedItems(Array.isArray(response) ? response : response.data || []);
            } else if (contentType === 'grammar') {
              const response = await api.getGrammarList({
                textbooks: foundSection.textbook || '',
                lessons: foundSection.lesson || '',
                limit: 100,
              });
              setLinkedItems(Array.isArray(response) ? response : response.data || []);
            } else if (contentType === 'practice') {
              const response = await api.getQuestionList({
                textbooks: foundSection.textbook || '',
                lessons: foundSection.lesson || '',
                limit: 100,
              });
              setLinkedItems(Array.isArray(response) ? response : response.data || []);
            } else {
              setLinkedItems([]);
            }
          } else {
            api.handleError('小节不存在');
          }
        } catch (error) {
          api.handleError('获取小节详情失败:', error);
        } finally {
          setIsLoading(false);
        }
      };

      fetchSectionDetail();
    }
  }, [id, sectionId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
        <Navigation />
        <main>
          <section className="pt-24 pb-12 md:pt-32 md:pb-20">
            <div className="container">
              <div className="text-center py-20">
                <div className="inline-block animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
                <p className="mt-4 text-gray-600">加载中...</p>
              </div>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    );
  }

  if (!section || !course) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
        <Navigation />
        <main>
          <section className="pt-24 pb-12 md:pt-32 md:pb-20">
            <div className="container">
              <div className="text-center py-20">
                <p className="text-gray-600">小节不存在</p>
                <a href={`/course/${id}`} className="mt-4 inline-block bg-primary hover:bg-primary/90 text-white px-6 py-3 rounded-lg transition-colors font-medium">
                  返回课程
                </a>
              </div>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    );
  }

  const contentType = section.content_type || section.contentType;
  const structuredContent = parseStructuredCourseContent(section.content);
  const structuredLayout = structuredContent?.layout || '';

  return (
    <div className={`course-section-page flex min-h-screen flex-col ${contentType === 'grammar' ? 'bg-white' : 'bg-[#f5f8fb]'}`}>
      <Head>
        <title>{section.name} - {course.name} - 日语学习网站</title>
        <meta name="description" content={section.name} />
      </Head>
      
      <Navigation />
      
      <main className="flex min-h-screen flex-1">
        <section className="w-full pt-20 pb-12 md:pt-24 md:pb-16">
          <div className="container max-w-6xl">
            {/* 面包屑导航 */}
            <div className={`course-page-breadcrumb mb-6 ${contentType === 'grammar' ? 'course-page-breadcrumb--grammar' : ''}`}>
              <nav className="flex" aria-label="Breadcrumb">
                <ol className="inline-flex items-center space-x-1 md:space-x-3">
                  <li className="inline-flex items-center">
                    <a href="/" className="text-gray-700 hover:text-primary">首页</a>
                  </li>
                  <li>
                    <div className="flex items-center">
                      <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">
                        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd"></path>
                      </svg>
                      <a href={`/course/${id}`} className="ml-2 text-gray-700 hover:text-primary">{course.name}</a>
                    </div>
                  </li>
                  <li aria-current="page">
                    <div className="flex items-center">
                      <svg className="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">
                        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd"></path>
                      </svg>
                      <span className="ml-2 text-gray-500">{section.name}</span>
                    </div>
                  </li>
                </ol>
              </nav>
            </div>
            
            {/* 小节内容 */}
            <div className="course-content-stage">
            <div className={`course-content-shell course-content-shell--${contentType || 'article'}`}>
              {section.content && (!section.content_type || section.content_type === 'article') && (
                <div className="course-reading-content mb-8">
                  {renderContent(section.content)}
                </div>
              )}

              {['conversation', 'reading', 'lesson'].includes(contentType) && section.content && (
                <div className={`course-annotated-surface course-annotated-surface--${structuredLayout || contentType} mb-8`}>
                  <div
                    className={`course-annotated-content ${structuredLayout ? `course-annotated-content--${structuredLayout}` : ''}`}
                    dangerouslySetInnerHTML={{
                      __html: renderCourseContentToHtml(section.content, {
                        firstLineAsTitle: contentType === 'reading',
                      }),
                    }}
                  />
                </div>
              )}

              {(section.content_type || section.contentType) === 'vocabulary' && (
                <div className="mb-8 grid gap-3 md:grid-cols-2">
                  {linkedItems.map((item) => {
                    const details = buildLinkedVocabularyDetails(item);
                    return (
                      <div key={item.id} className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-xl font-bold text-gray-900">{item.japanese}</div>
                            {details.pronunciation && <div className="text-sm text-gray-500">{details.pronunciation}</div>}
                          </div>
                          <span className="rounded bg-blue-50 px-2 py-1 text-xs font-medium text-blue-600">
                            {formatVocabularyField('level', item.level) || item.level}
                          </span>
                        </div>
                        <div className="mt-3 text-gray-700">{item.chinese}</div>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs">
                          {details.category && <span className="rounded bg-white px-2 py-1 text-gray-600 ring-1 ring-gray-200">词性: {details.category}</span>}
                          {details.pitchAccent && <span className="rounded bg-sky-50 px-2 py-1 text-sky-700 ring-1 ring-sky-100">声调: {details.pitchAccent}</span>}
                          {details.tags.map((tag) => <span key={tag} className="rounded bg-amber-50 px-2 py-1 text-amber-700 ring-1 ring-amber-100">{tag}</span>)}
                        </div>
                      </div>
                    );
                  })}
                  {linkedItems.length === 0 && <p className="text-gray-600">暂无关联词汇</p>}
                </div>
              )}

              {(section.content_type || section.contentType) === 'grammar' && (
                <div className="mb-8">
                  {linkedItems.map((item) => (
                    <LinkedGrammarCard key={`${sectionId}-${item.id}`} item={item} />
                  ))}
                  {linkedItems.length === 0 && <p className="text-gray-600">暂无关联语法</p>}
                </div>
              )}

              {contentType === 'practice' && (
                <div className="mb-8 space-y-4">
                  {linkedItems.map((item, index) => {
                    const options = parseQuestionOptions(item.options);
                    const isAnswerRevealed = revealedQuestionIds.includes(item.id);

                    return (
                      <article key={item.id} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-start gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-sky-200 bg-sky-50 text-sm font-semibold text-sky-700">
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            {item.passage && <p className="mb-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">{item.passage}</p>}
                            <p className="whitespace-pre-wrap text-base font-medium leading-7 text-slate-900">{item.question_text || item.question}</p>
                            {options.length > 0 && (
                              <ol className="mt-4 grid gap-2 md:grid-cols-2">
                                {options.map((option, optionIndex) => (
                                  <li key={`${item.id}-${optionIndex}`} className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-6 text-slate-700">
                                    <span className="mr-2 font-semibold text-slate-500">{String.fromCharCode(65 + optionIndex)}.</span>
                                    {option}
                                  </li>
                                ))}
                              </ol>
                            )}
                            <div className="mt-4 flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                className="rounded border border-sky-300 bg-white px-3 py-1.5 text-sm font-medium text-sky-700 transition-colors hover:bg-sky-50"
                                onClick={() => setRevealedQuestionIds((ids) => (
                                  ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id]
                                ))}
                              >
                                {isAnswerRevealed ? '收起答案' : '查看答案'}
                              </button>
                              {item.level && <span className="text-xs text-slate-500">{item.level}</span>}
                            </div>
                            {isAnswerRevealed && (
                              <div className="mt-4 rounded border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm leading-6 text-slate-700">
                                <p><span className="font-semibold text-emerald-800">答案：</span>{formatQuestionAnswer(item)}</p>
                                {item.explanation && <p className="mt-2"><span className="font-semibold text-emerald-800">解析：</span>{item.explanation}</p>}
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                  {linkedItems.length === 0 && <p className="text-gray-600">暂无关联练习题</p>}
                </div>
              )}

              {(section.videoUrl || section.video_url) && (
                <div className="mb-8">
                  <div className="aspect-w-16 aspect-h-9">
                    <iframe 
                      src={section.videoUrl || section.video_url}
                      frameBorder="0" 
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                      allowFullScreen 
                      className="w-full h-full rounded-lg"
                      title={section.name}
                    ></iframe>
                  </div>
                </div>
              )}
              
              {!section.content && !section.videoUrl && !section.video_url && !['vocabulary', 'grammar', 'practice'].includes(section.content_type || section.contentType) && (
                <p className="text-gray-600 mb-8">暂无内容</p>
              )}
              </div>

              <div className={`course-content-actions ${structuredLayout ? `course-content-actions--${structuredLayout}` : ''}`}>
                <a href={`/course/${id}`} className="course-back-link">
                  <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M11.75 4.75 6.5 10l5.25 5.25" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>返回课程</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      
      <Footer />
      <style jsx global>{`
        .course-page-breadcrumb,
        .course-content-stage {
          width: 100%;
          max-width: 72rem;
          margin: 0 auto;
        }
        .course-content-stage {
          display: grid;
          grid-template-rows: minmax(0, 1fr) auto;
          min-height: calc(100vh - 15.5rem);
        }
        .course-content-shell {
          width: 100%;
          margin-bottom: 1.25rem;
        }
        .course-content-shell--conversation,
        .course-content-shell--lesson {
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        .course-content-actions {
          box-sizing: border-box;
          width: 100%;
          display: flex;
          align-items: flex-end;
          min-height: 3rem;
          padding: 1rem 0 0;
        }
        .course-page-breadcrumb--grammar,
        .course-content-shell--grammar,
        .course-content-shell--grammar + .course-content-actions {
          max-width: 56rem;
          margin-right: auto;
          margin-left: auto;
        }
        .course-content-shell--reading,
        .course-content-shell--article {
          max-width: 68rem;
          margin: 0 auto 1.25rem;
        }
        .course-content-shell--reading + .course-content-actions,
        .course-content-shell--article + .course-content-actions {
          max-width: 68rem;
          margin-right: auto;
          margin-left: auto;
        }
        .course-content-actions--patterns,
        .course-content-actions--examples {
          max-width: 68rem;
          margin-right: auto;
          margin-left: 0;
        }
        .course-back-link {
          display: inline-flex;
          align-items: center;
          gap: 0.375rem;
          padding: 0.25rem 0;
          color: #526779;
          font-size: 0.9375rem;
          font-weight: 600;
          transition: color 160ms ease, transform 160ms ease;
        }
        .course-back-link svg {
          width: 1.125rem;
          height: 1.125rem;
        }
        .course-back-link:hover {
          color: #2d7fae;
          transform: translateX(-2px);
        }
        .course-back-link:focus-visible {
          outline: 2px solid #5badd9;
          outline-offset: 4px;
        }
        .course-reading-content {
          box-sizing: border-box;
          width: 100%;
          margin: 0 auto 1.5rem;
          padding: 2.25rem 2.5rem 2.5rem;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 0.5rem;
          color: #334155;
          font-size: 1rem;
          line-height: 2;
        }
        .course-reading-content > div,
        .course-reading-content p,
        .course-reading-content li {
          font-size: inherit !important;
          line-height: inherit !important;
        }
        .course-reading-content h1,
        .course-reading-content h2,
        .course-reading-content h3 {
          color: #1e293b;
          font-weight: 700;
          line-height: 1.35;
          margin: 0 0 1.5rem;
        }
        .course-reading-content h1 {
          padding-bottom: 1rem;
          border-bottom: 1px solid #e2e8f0;
          font-size: 1.625rem !important;
        }
        .course-reading-content h2 { font-size: 1.25rem !important; }
        .course-reading-content h3 { font-size: 1.125rem !important; }
        .course-reading-content h1 + p {
          margin-top: 0 !important;
        }
        .course-reading-content p {
          margin: 0 0 1.25rem !important;
        }
        .course-annotated-surface {
          box-sizing: border-box;
          width: 100%;
          padding: 2rem 2.25rem;
          background: #ffffff;
          border: 1px solid #dbe7f0;
          border-radius: 0.5rem;
        }
        .course-annotated-surface--reading {
          padding: 3rem 3.75rem 3.25rem;
          border-color: #dce7ef;
          border-top: 3px solid #8ebfda;
          box-shadow: 0 1px 2px rgba(65, 92, 112, 0.05);
        }
        .course-annotated-surface--patterns,
        .course-annotated-surface--examples {
          max-width: 68rem;
          padding: 0;
          background: transparent;
          border: 0;
        }
        .course-annotated-surface--patterns {
          max-width: 68rem;
        }
        .course-annotated-content {
          color: #334155;
          font-size: 1.375rem;
          font-weight: 400;
          line-height: 2.05;
          letter-spacing: 0;
        }
        .course-annotated-content p {
          margin: 0 0 1rem;
        }
        .course-learning-layout {
          display: grid;
          gap: 1rem;
        }
        .course-learning-layout--patterns {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 1rem;
        }
        .course-learning-layout--patterns .course-learning-pattern {
          display: grid;
          grid-template-columns: 2.3rem minmax(0, 1fr);
          gap: 0.9rem;
          align-content: center;
          min-height: 13.5rem;
          padding: 1.5rem;
          background: #ffffff;
          border: 1px solid #d5e0ea;
          border-top: 3px solid #7e9fba;
          border-radius: 0.5rem;
          box-shadow: 0 2px 6px rgba(43, 63, 82, 0.045);
        }
        .course-learning-layout--patterns .course-learning-pattern + .course-learning-pattern {
          border-top: 3px solid #7e9fba;
        }
        .course-learning-title {
          margin: 0 auto 0.5rem;
          padding: 0 1rem 0.9rem;
          border-bottom: 1px solid #dce8ef;
          color: #1f3a4c;
          font-size: 1.75rem;
          font-weight: 700;
          line-height: 1.45;
          text-align: center;
        }
        .course-learning-block {
          box-sizing: border-box;
          background: #ffffff;
          border: 1px solid #d5dee8;
          border-radius: 0.5rem;
          box-shadow: 0 1px 2px rgba(43, 63, 82, 0.05);
        }
        .course-learning-pattern {
          display: grid;
          grid-template-columns: 2.25rem minmax(0, 1fr);
          gap: 0.75rem;
          align-items: start;
          padding: 1rem 1.5rem;
          background: transparent;
          border: 0;
          border-radius: 0;
          box-shadow: none;
        }
        .course-learning-index {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          align-self: start;
          min-width: 2rem;
          height: 2rem;
          margin-top: 0.15rem;
          background: #eef4f8;
          border: 1px solid #bbcedc;
          border-radius: 0.25rem;
          color: #426581;
          font-size: 0.875rem;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .course-learning-pattern-text,
        .course-learning-example-prompt,
        .course-learning-example-answer,
        .course-learning-reading-paragraph,
        .course-learning-dialogue-narration {
          margin: 0 !important;
        }
        .course-learning-example {
          overflow: hidden;
        }
        .course-learning-example-question {
          display: grid;
          grid-template-columns: 2.4rem minmax(0, 1fr);
          gap: 0.85rem;
          align-items: start;
          padding: 1.2rem 1.5rem 1.1rem;
          background: #f5f8fb;
          border-bottom: 1px solid #dbe4ed;
          border-left: 4px solid #6c89a4;
        }
        .course-learning-example-index {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 2.15rem;
          height: 2.15rem;
          margin-top: 0.1rem;
          background: #ffffff;
          border: 1px solid #afc1d1;
          border-radius: 0.25rem;
          color: #45647e;
          font-size: 0.875rem;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
        }
        .course-learning-example-prompt {
          padding: 0;
          color: #263e53;
          font-weight: 600;
        }
        .course-learning-example-answer {
          padding: 1.15rem 1.5rem 1.3rem;
          background: #ffffff;
          color: #42566a;
        }
        .course-learning-layout--reading {
          gap: 1.5rem;
        }
        .course-learning-layout--reading .course-learning-reading-paragraph {
          margin-bottom: 0 !important;
        }
        .course-annotated-content .course-text-center {
          text-align: center;
        }
        .course-annotated-content strong {
          color: inherit;
          font-weight: 700;
        }
        .course-annotated-content .course-section-colored-text {
          color: var(--course-section-color);
          font-weight: 700;
        }
        .course-annotated-content .course-reading-title {
          margin: 0 0 2rem;
          padding-bottom: 1.125rem;
          border-bottom: 1px solid #e2e8f0;
          color: #1e293b;
          font-size: 1.875rem;
          font-weight: 700;
          line-height: 1.4;
        }
        .course-annotated-content .course-reading-title .course-section-emphasis {
          color: inherit;
        }
        .course-dialogue-line {
          display: grid;
          grid-template-columns: 5em 0.7em minmax(0, 1fr);
          column-gap: 0.12em;
          align-items: start;
          margin: 0 0 1.2rem;
        }
        .course-dialogue-speaker {
          min-width: 0;
          text-align: right;
          white-space: nowrap;
          font-weight: 700;
          color: #1e293b;
        }
        .course-dialogue-colon {
          text-align: center;
        }
        .course-dialogue-text {
          min-width: 0;
        }
        .course-annotated-content ruby {
          ruby-position: over;
          ruby-align: center;
          white-space: nowrap;
        }
        .course-annotated-content rt {
          font-size: 0.48em;
          font-weight: 500;
          letter-spacing: 0;
          line-height: 1;
          color: #526779;
        }
        .course-section-emphasis {
          color: #276a9d;
          font-weight: 600;
        }
        @media (max-width: 640px) {
          .course-content-stage {
            min-height: calc(100svh - 12.5rem);
          }
          .course-reading-content {
            font-size: 1rem;
            line-height: 1.8;
          }
          .course-annotated-surface {
            padding: 1.125rem;
          }
          .course-annotated-surface--reading {
            padding: 1.5rem 1.25rem 1.75rem;
            border-top-width: 2px;
          }
          .course-annotated-surface--patterns,
          .course-annotated-surface--examples {
            max-width: none;
            padding: 0;
          }
          .course-reading-content {
            padding: 1.125rem;
            line-height: 1.9;
          }
          .course-annotated-content {
            font-size: 1.0625rem;
            line-height: 1.95;
          }
          .course-annotated-content .course-reading-title {
            margin-bottom: 1.25rem;
            padding-bottom: 0.875rem;
            font-size: 1.25rem;
          }
          .course-annotated-content rt {
            font-size: 0.55em;
          }
          .course-learning-layout {
            gap: 0.75rem;
          }
          .course-learning-layout--patterns {
            grid-template-columns: minmax(0, 1fr);
            gap: 0.75rem;
          }
          .course-learning-title {
            margin-bottom: 0.25rem;
            padding-bottom: 0.75rem;
            font-size: 1.35rem;
          }
          .course-learning-pattern {
            grid-template-columns: 1.9rem minmax(0, 1fr);
            gap: 0.5rem;
            padding: 0.875rem 1rem;
          }
          .course-learning-layout--patterns .course-learning-pattern {
            grid-column: auto;
            min-height: 0;
            padding: 1.15rem 1rem;
          }
          .course-learning-layout--patterns .course-learning-pattern {
            grid-template-columns: 2rem minmax(0, 1fr);
            gap: 0.65rem;
          }
          .course-learning-example-prompt {
            padding: 0;
          }
          .course-learning-example-question {
            grid-template-columns: 2rem minmax(0, 1fr);
            gap: 0.65rem;
            padding: 1rem;
          }
          .course-learning-example-index {
            min-width: 1.8rem;
            height: 1.8rem;
            font-size: 0.75rem;
          }
          .course-learning-example-answer {
            padding: 0.9rem 1rem 1rem;
          }
          .course-dialogue-line {
            grid-template-columns: 5em 0.7em minmax(0, 1fr);
            margin-bottom: 1rem;
          }
        }
      `}</style>
    </div>
  );
};

export default SectionDetail;
