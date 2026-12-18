import { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { message } from 'antd';
import Navigation from '../../components/layout/Navigation';
import { api } from '../../lib/api';
import GrammarContent from '../../components/grammar/GrammarContent';
import { levelConfig } from '../../components/grammar/grammarStyles';

const GrammarDetail = () => {
  const router = useRouter();
  const { id } = router.query;
  const [currentUser, setCurrentUser] = useState(null);
  const [grammar, setGrammar] = useState(null);
  const [favorites, setFavorites] = useState([]);

  useEffect(() => {
    const user = localStorage.getItem('currentUser');
    if (user) {
      setCurrentUser(JSON.parse(user));
    }
    if (id) {
      const fetchGrammar = async () => {
        try {
          setGrammar(null);
          const response = await api.getGrammarList({ id, limit: 1 });
          const grammarList = response?.data || [];
          const found = grammarList.find(g => g.id === parseInt(id, 10));
          if (found) setGrammar(found);
        } catch (error) {
          api.handleError('Failed to fetch grammar:', error);
        }
      };
      fetchGrammar();
    }
  }, [id]);

  useEffect(() => {
    const user = localStorage.getItem('currentUser');
    if (user) {
      const parsedUser = JSON.parse(user);
      if (parsedUser && parsedUser.id && typeof parsedUser.id === 'number' && parsedUser.id > 0) {
        const fetchFavorites = async () => {
          try {
            const favoriteIds = await api.getFavorites(parsedUser.id, 'grammar');
            setFavorites(favoriteIds);
          } catch (error) {
            api.handleError('Failed to fetch favorites:', error);
          }
        };
        fetchFavorites();
      }
    }
  }, [id]);

  const toggleFavorite = async () => {
    if (!grammar) return;
    if (!currentUser) {
      showToast('请先登录后再收藏', 'warning');
      router.push('/login');
      return;
    }
    try {
      if (favorites.includes(grammar.id)) {
        await api.removeFavorite(currentUser.id, 'grammar', grammar.id);
        setFavorites(favorites.filter(fid => fid !== grammar.id));
      } else {
        await api.addFavorite(currentUser.id, 'grammar', grammar.id);
        setFavorites([...favorites, grammar.id]);
      }
    } catch {
      // API errors are shown by lib/api.js.
    }
  };

  const showToast = (msg, type = 'info') => { message[type](msg); };

  if (!grammar) {
    return (
      <div className="min-h-screen bg-white">
        <Head><title>语法详情 — 星空日语</title></Head>
        <Navigation />
        <div className="flex items-center justify-center min-h-[80vh]">
          <div className="text-center">
            <div className="w-10 h-10 rounded-full border-[3px] border-violet-200 border-t-violet-500 animate-spin mx-auto mb-4" />
            <p className="text-gray-400 text-sm">加载语法详情...</p>
          </div>
        </div>
      </div>
    );
  }

  const lc = levelConfig[grammar.level] || levelConfig['N5'];
  const isFavorited = favorites.includes(grammar.id);

  return (
    <div className="min-h-screen bg-white">
      <Head>
        <title>{grammar.grammarPoint} — 语法详情 — 星空日语</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="true" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      </Head>

      <Navigation />

      <main>
        {/* ═══════ Hero ═══════ */}
        <section className={`relative pt-28 pb-10 md:pt-40 md:pb-16 overflow-hidden`}>
          {/* Background */}
          <div className={`absolute inset-0 bg-gradient-to-br ${lc.heroGradient} pointer-events-none`} />
          <div className={`absolute -top-24 -right-24 w-[380px] h-[380px] rounded-full bg-gradient-to-br ${lc.heroGlow} blur-3xl pointer-events-none`} />
          <div className="absolute -bottom-16 -left-16 w-[250px] h-[250px] rounded-full bg-gradient-to-tr from-violet-100/30 to-purple-100/20 blur-3xl pointer-events-none" />
          <div className="absolute inset-0 bg-[linear-gradient(rgba(148,163,184,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.03)_1px,transparent_1px)] bg-[size:48px_48px] pointer-events-none" />

          <div className="container relative z-10">
            <div className="max-w-3xl">
     
              {/* Level badge */}
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${lc.bg} ${lc.text} ring-1 ${lc.border} mb-4`}>
                <span className={`w-1.5 h-1.5 rounded-full ${lc.dot}`} />
                {grammar.level || 'N5'}
              </span>

              {/* Title */}
              <h1 className="text-3xl md:text-5xl font-extrabold text-gray-900 mb-3 tracking-tight leading-tight">
                {grammar.grammarPoint}
              </h1>

              {/* Quick meaning preview */}
              {grammar.chineseBriefMeaning && (
                <p className="text-gray-500 text-lg mb-6 leading-relaxed max-w-2xl whitespace-pre-wrap break-words">
                  {grammar.chineseBriefMeaning}
                </p>
              )}

              {/* Favorite button */}
              <button
                onClick={toggleFavorite}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 ${
                  isFavorited
                    ? 'bg-red-50 text-red-600 ring-1 ring-red-200 shadow-sm'
                    : 'bg-white/80 backdrop-blur-sm text-gray-600 border border-gray-200 hover:border-red-200 hover:text-red-500 hover:bg-red-50 hover:shadow-sm'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill={isFavorited ? "currentColor" : "none"} viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                </svg>
                {isFavorited ? '已收藏' : '收藏语法点'}
              </button>
            </div>
          </div>
        </section>

        {/* ═══════ Content ═══════ */}
        <section className="pb-24">
          <div className="container">
            <div className="max-w-4xl">

              <GrammarContent key={grammar.id} grammar={grammar} />

              {/* ── Bottom navigation ── */}
              <div className="mt-16 pt-10 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => router.push('/learning-center/grammar')}
                    className={`group inline-flex items-center gap-2.5 px-5 py-3 rounded-2xl text-sm font-semibold transition-all duration-300 border ${lc.border} ${lc.bg} ${lc.text} hover:shadow-md hover:-translate-y-0.5`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                    返回语法列表
                  </button>
                  <span className={`text-xs font-medium px-3 py-1.5 rounded-full ${lc.bg} ${lc.text} ring-1 ${lc.border}`}>
                    {grammar.level}
                  </span>
                </div>
              </div>

            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default GrammarDetail;
