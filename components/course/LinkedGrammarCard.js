import GrammarContent from '../grammar/GrammarContent';
import { levelConfig } from '../grammar/grammarStyles';

export default function LinkedGrammarCard({ item }) {
  const lc = levelConfig[item.level] || levelConfig.N5;

  return (
    <article className="mb-12 last:mb-0">
      <header className={`relative mb-8 overflow-hidden rounded-2xl border ${lc.border} bg-gradient-to-br ${lc.heroGradient} px-6 py-7 md:px-8 md:py-9`}>
        <div aria-hidden="true" className={`pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-gradient-to-br ${lc.heroGlow} blur-3xl`} />
        <div className="relative">
          <span className={`mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${lc.bg} ${lc.text} ${lc.border}`}>
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${lc.dot}`} />
            {item.level || 'N5'}
          </span>
          <h2 lang="ja" className="text-3xl font-extrabold leading-tight tracking-tight text-gray-900 md:text-5xl">
            {item.grammarPoint}
          </h2>
          {item.chineseBriefMeaning && <p className="mt-3 text-lg leading-relaxed text-gray-500 whitespace-pre-wrap break-words">{item.chineseBriefMeaning}</p>}
        </div>
      </header>
      <GrammarContent grammar={item} headingAs="h3" />
    </article>
  );
}
