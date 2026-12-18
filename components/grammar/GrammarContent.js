import { useId, useState } from 'react';
import { useRouter } from 'next/router';
import { buildLinkedGrammarDetails } from '../../lib/courseLinkedContent';
import { sectionColors } from './grammarStyles';

export default function GrammarContent({ grammar: item, headingAs: SectionHeading = 'h2' }) {
  const router = useRouter();
  const answerPrefix = useId();
  const [showAnswers, setShowAnswers] = useState({});
  const details = buildLinkedGrammarDetails(item);
  const grammar = {
    ...item,
    ...details,
    translationExercises: details.exercises.map(exercise => exercise.question),
    referenceAnswers: details.exercises.map(exercise => exercise.answer),
  };
  const hasExamples = grammar.examples.length > 0;
  const hasExercises = grammar.translationExercises.length > 0;
  const relatedGrammars = details.relatedGrammars;
  const hasRelatedGrammars = relatedGrammars.length > 0;
  const allAnswersVisible = details.exercises.some(exercise => exercise.answer)
    && details.exercises.every((exercise, index) => !exercise.answer || showAnswers[index]);
  const revealAllAnswers = () => {
    const next = {};
    details.exercises.forEach((exercise, index) => {
      if (exercise.answer) next[index] = !allAnswersVisible;
    });
    setShowAnswers(next);
  };

  return (
    <div className="min-w-0 break-words">
              {/* ── Meanings ── */}
              {(grammar.japaneseMeaning || grammar.chineseMeaning) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-8">
                  {grammar.japaneseMeaning && (
                    <div className="group relative bg-white rounded-2xl border border-indigo-100 p-6 hover:shadow-lg hover:shadow-indigo-50 hover:-translate-y-0.5 transition-all duration-300 overflow-hidden">
                      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-400 to-blue-400 rounded-t-2xl" />
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center text-sm font-bold shadow-sm">
                          日
                        </div>
                        <span className="text-xs font-bold text-indigo-400 uppercase tracking-[0.15em]">日文释义</span>
                      </div>
                      <p className="text-gray-800 text-lg leading-relaxed font-medium whitespace-pre-wrap break-words min-w-0">
                        {grammar.japaneseMeaning}
                      </p>
                    </div>
                  )}
                  {grammar.chineseMeaning && (
                    <div className="group relative bg-white rounded-2xl border border-amber-100 p-6 hover:shadow-lg hover:shadow-amber-50 hover:-translate-y-0.5 transition-all duration-300 overflow-hidden">
                      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 to-orange-400 rounded-t-2xl" />
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center text-sm font-bold shadow-sm">
                          中
                        </div>
                        <span className="text-xs font-bold text-amber-400 uppercase tracking-[0.15em]">中文释义</span>
                      </div>
                      <p className="text-gray-800 text-lg leading-relaxed font-medium whitespace-pre-wrap break-words min-w-0">
                        {grammar.chineseMeaning}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* ── Continuation ── */}
              {grammar.continuation && (
                <div className="relative bg-white rounded-2xl border border-purple-100 p-6 mb-8 hover:shadow-md transition-shadow overflow-hidden">
                  <div className="absolute top-0 left-6 right-6 h-[2px] bg-gradient-to-r from-purple-300 to-violet-300 rounded-full" />
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-purple-100 text-purple-600 rounded-xl flex items-center justify-center shadow-sm">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                    </div>
                    <div>
                      <span className="text-xs font-bold text-gray-400 uppercase tracking-[0.15em]">接续方式</span>
                    </div>
                  </div>
                  <div className="bg-gradient-to-br from-purple-50/50 to-violet-50/50 rounded-xl px-5 py-4 border border-purple-100/50">
                    <code className="text-gray-800 text-lg font-medium tracking-wide whitespace-pre-wrap break-words min-w-0">{grammar.continuation}</code>
                  </div>
                </div>
              )}

              {/* ── Attention Points ── */}
              {grammar.attentionPoints && (
                <div className="relative bg-gradient-to-br from-amber-50/60 to-orange-50/40 rounded-2xl border border-amber-200 p-6 mb-8">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center shadow-sm">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                      </svg>
                    </div>
                    <div>
                      <span className="text-xs font-bold text-amber-500 uppercase tracking-[0.15em]">注意事项</span>
                    </div>
                  </div>
                  <div className="bg-white/70 backdrop-blur-sm rounded-xl px-5 py-4 border border-amber-100/50">
                    <p className="text-gray-700 leading-relaxed whitespace-pre-wrap break-words min-w-0">{grammar.attentionPoints}</p>
                  </div>
                </div>
              )}


              {/* ── Examples ── */}
              {hasExamples && (
                <div className="mb-10">
                  {/* Section header */}
                  <div className="flex items-center gap-3 mb-6">
                    <div className={`w-1 h-7 rounded-full bg-gradient-to-b from-blue-400 to-cyan-400`} />
                    <SectionHeading className="text-xl md:text-2xl font-bold text-gray-900">例句</SectionHeading>
                    <span className="text-xs text-gray-400 bg-gray-100 px-2.5 py-0.5 rounded-full">
                      {grammar.examples.filter(ex => ex && ex.trim() !== '').length} 句
                    </span>
                  </div>

                  <div className="space-y-3">
                    {grammar.examples.filter(ex => ex && ex.trim() !== '').map((example, i) => (
                      <div key={i}
                        className="group flex items-start gap-4 bg-white rounded-xl border border-gray-100 p-5 hover:border-blue-200 hover:shadow-md hover:shadow-blue-50 transition-all duration-300"
                      >
                        <span className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold text-white shadow-sm bg-gradient-to-br ${sectionColors[i % 6].gradient}`}>
                          {i + 1}
                        </span>
                        <p className="text-gray-800 text-base leading-relaxed pt-1 whitespace-pre-wrap break-words min-w-0">{example}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Translation Exercises ── */}
              {hasExercises && (
                <div className="mb-10">
                  {/* Section header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                    <div className="flex items-center gap-3">
                      <div className="w-1 h-7 rounded-full bg-gradient-to-b from-emerald-400 to-green-400" />
                      <SectionHeading className="text-xl md:text-2xl font-bold text-gray-900">翻译练习</SectionHeading>
                      <span className="text-xs text-gray-400 bg-gray-100 px-2.5 py-0.5 rounded-full">
                        {grammar.translationExercises.filter(ex => ex && ex.trim() !== '').length} 题
                      </span>
                    </div>
                    {/* Reveal all button */}
                    {grammar.referenceAnswers && grammar.referenceAnswers.some(a => a) && (
                      <button
                        onClick={revealAllAnswers}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-600 bg-emerald-50 rounded-xl hover:bg-emerald-100 hover:text-emerald-700 transition-all duration-300"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                        {allAnswersVisible ? '全部收起答案' : '全部显示答案'}
                      </button>
                    )}
                  </div>

                  <div className="space-y-4">
                    {grammar.translationExercises.filter(ex => ex && ex.trim() !== '').map((exercise, i) => (
                      <div key={i} className="bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-md transition-all duration-300">
                        {/* Exercise */}
                        <div className="p-5">
                          <div className="flex items-start gap-4">
                            <span className="flex-shrink-0 w-8 h-8 bg-gradient-to-br from-emerald-400 to-green-500 text-white rounded-xl flex items-center justify-center text-sm font-bold shadow-sm">
                              {i + 1}
                            </span>
                            <p className="text-gray-800 text-base leading-relaxed flex-1 pt-1 whitespace-pre-wrap break-words min-w-0">{exercise}</p>
                          </div>
                        </div>

                        {/* Answer area */}
                        {grammar.referenceAnswers[i] && (
                          <div className={`border-t px-5 py-4 transition-all duration-300 ${
                            showAnswers[i] ? 'bg-emerald-50/50 border-emerald-100' : 'bg-gray-50/50 border-gray-100'
                          }`}>
                            <button
                              type="button"
                              aria-expanded={Boolean(showAnswers[i])}
                              aria-controls={`${answerPrefix}-${i}`}
                              onClick={() => setShowAnswers(previous => ({ ...previous, [i]: !previous[i] }))}
                              className="inline-flex min-h-11 items-center gap-2 rounded text-sm font-medium text-emerald-600 hover:text-emerald-700 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-500"
                            >
                              <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                              {showAnswers[i] ? '收起答案' : '点击查看参考答案'}
                            </button>
                            <div id={`${answerPrefix}-${i}`} hidden={!showAnswers[i]} className="mt-2">
                              <span className="text-xs font-semibold text-emerald-500 tracking-wider block mb-1">参考答案</span>
                              <p lang="ja" className="text-emerald-800 text-sm leading-relaxed whitespace-pre-wrap break-words">{grammar.referenceAnswers[i]}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Related Grammars ── */}
              {hasRelatedGrammars && (
                <div className="mb-10">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-1 h-7 rounded-full bg-gradient-to-b from-violet-400 to-purple-500" />
                    <SectionHeading className="text-xl md:text-2xl font-bold text-gray-900">关联语法</SectionHeading>
                    <span className="text-xs text-gray-400 bg-gray-100 px-2.5 py-0.5 rounded-full">
                      {relatedGrammars.length} 个
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {relatedGrammars.map((item, index) => (
                      <button
                        key={`${item.id}-${index}`}
                        type="button"
                        onClick={() => router.push(`/grammar/${item.id}`)}
                        className="group text-left bg-white rounded-xl border border-violet-100 p-5 hover:border-violet-300 hover:shadow-md hover:shadow-violet-50 hover:-translate-y-0.5 transition-all duration-300"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-gray-900 font-semibold mt-1 group-hover:text-violet-700 transition-colors">
                              {item.grammar}
                            </p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Empty State ── */}
              {!grammar.chineseBriefMeaning && !grammar.japaneseMeaning && !grammar.chineseMeaning && !grammar.continuation && !grammar.attentionPoints && !hasRelatedGrammars && !hasExamples && !hasExercises && (
                <div className="text-center py-20 bg-gray-50 rounded-3xl">
                  <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">暂无详细内容</h3>
                  <p className="text-gray-500 text-sm">该语法点的详细释义、例句和练习正在完善中</p>
                </div>
              )}

    </div>
  );
}
