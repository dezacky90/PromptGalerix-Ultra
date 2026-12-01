import { useState, useEffect, useCallback, useMemo, memo } from 'react';
import { Search, X, TrendingUp, Sparkles } from 'lucide-react';
import { supabase, Prompt } from '../lib/supabase';
import { PromptCard } from '../components/PromptCard';
import { useAuth } from '../contexts/AuthContext';

export const SearchPage = memo(function SearchPage() {
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Prompt[]>([]);
  const [savedPromptIds, setSavedPromptIds] = useState<Set<string>>(new Set());
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [popularTags, setPopularTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [hasFetchedTags, setHasFetchedTags] = useState(false);

  useEffect(() => {
    if (!user) {
      setSavedPromptIds(new Set());
      return;
    }

    supabase
      .from('user_saved_prompts')
      .select('prompt_id')
      .eq('user_id', user.id)
      .then(({ data, error }) => {
        if (error) {
          console.error('Error fetching saved prompts:', error);
          return;
        }
        setSavedPromptIds(new Set((data || []).map((item) => item.prompt_id)));
      });
  }, [user]);

  useEffect(() => {
    const saved = localStorage.getItem('recentSearches');
    if (saved) {
      setRecentSearches(JSON.parse(saved));
    }
    if (!hasFetchedTags) {
      fetchPopularTags();
      setHasFetchedTags(true);
    }
  }, [hasFetchedTags]);

  useEffect(() => {
    if (searchQuery.length > 0) {
      performSearch();
    } else {
      setSearchResults([]);
      setHasSearched(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    const channel = supabase
      .channel('search-prompts-changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'prompts',
        },
        (payload) => {
          setSearchResults((prev) =>
            prev.map((p) =>
              p.id === payload.new.id ? (payload.new as Prompt) : p
            )
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'prompts',
        },
        (payload) => {
          setSearchResults((prev) => prev.filter((p) => p.id !== payload.old.id));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function fetchPopularTags() {
    const { data } = await supabase
      .from('prompts')
      .select('tags')
      .limit(50);

    if (data) {
      const allTags = data.flatMap(p => p.tags);
      const tagCounts = allTags.reduce((acc, tag) => {
        acc[tag] = (acc[tag] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const sorted = Object.entries(tagCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
        .map(([tag]) => tag);

      setPopularTags(sorted);
    }
  }

  async function performSearch() {
    if (!searchQuery.trim()) return;

    setLoading(true);
    setHasSearched(true);

    const { data, error } = await supabase
      .from('prompts')
      .select('*')
      .or(`title.ilike.%${searchQuery}%,content.ilike.%${searchQuery}%,tags.cs.{${searchQuery}}`)
      .order('copy_count', { ascending: false })
      .limit(20);

    if (!error && data) {
      setSearchResults(data);
    }

    setLoading(false);
  }

  function handleSearch(query: string) {
    setSearchQuery(query);
    if (query.trim()) {
      const updated = [query, ...recentSearches.filter(s => s !== query)].slice(0, 5);
      setRecentSearches(updated);
      localStorage.setItem('recentSearches', JSON.stringify(updated));
    }
  }

  function clearSearch() {
    setSearchQuery('');
    setSearchResults([]);
    setHasSearched(false);
  }

  function removeRecentSearch(search: string) {
    const updated = recentSearches.filter(s => s !== search);
    setRecentSearches(updated);
    localStorage.setItem('recentSearches', JSON.stringify(updated));
  }

  const handleSaveToggle = useCallback((id: string, isSaved: boolean) => {
    setSavedPromptIds((prev) => {
      const next = new Set(prev);
      if (isSaved) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const handleCopy = useCallback((id: string) => {
    setSearchResults(prev =>
      prev.map(p => p.id === id ? { ...p, copy_count: p.copy_count + 1 } : p)
    );

    supabase.rpc('increment_copy_count', { prompt_id: id }).catch((error) => {
      console.error('Failed to increment copy count:', error);
    });

    // Track user activity if authenticated
    if (user) {
      supabase.rpc('record_prompt_copy', {
        p_user_id: user.id,
        p_prompt_id: id
      }).catch((error) => {
        console.error('Failed to record user copy activity:', error);
      });
    }
  }, [user]);

  return (
    <div className="min-h-full pb-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8">
        <div className="flex items-center justify-center gap-2 mb-4">
          <Sparkles className="text-blue-600" size={20} />
          <h2 className="text-xl font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
            PromptGalerix
          </h2>
        </div>
        <div className="mb-6">
          <div className="relative">
            <Search
              className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400"
              size={20}
            />
            <input
              type="text"
              placeholder="Search prompts, tags, or categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-12 py-4 rounded-2xl border border-gray-200 focus:border-blue-400 focus:ring-4 focus:ring-blue-100 outline-none transition bg-white shadow-sm text-base"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={clearSearch}
                className="absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={20} />
              </button>
            )}
          </div>
        </div>

        {!hasSearched && (
          <div className="space-y-6">
            {recentSearches.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-gray-700 mb-3">Recent Searches</h2>
                <div className="space-y-2">
                  {recentSearches.map((search, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between bg-white rounded-xl px-4 py-3 shadow-sm"
                    >
                      <button
                        onClick={() => handleSearch(search)}
                        className="flex-grow text-left text-gray-700 hover:text-blue-600 transition-colors"
                      >
                        {search}
                      </button>
                      <button
                        onClick={() => removeRecentSearch(search)}
                        className="text-gray-400 hover:text-gray-600 transition-colors ml-2"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {popularTags.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="text-blue-600" size={18} />
                  <h2 className="text-sm font-semibold text-gray-700">Popular Tags</h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  {popularTags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => handleSearch(tag)}
                      className="px-4 py-2 bg-white text-gray-700 rounded-full text-sm font-medium hover:bg-blue-50 hover:text-blue-600 transition shadow-sm border border-gray-100"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {loading && (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent"></div>
          </div>
        )}

        {hasSearched && !loading && (
          <div>
            <div className="mb-4">
              <p className="text-sm text-gray-600">
                Found {searchResults.length} {searchResults.length === 1 ? 'result' : 'results'}
                {searchQuery && ` for "${searchQuery}"`}
              </p>
            </div>

            {searchResults.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-500">No prompts found. Try different keywords.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {searchResults.map((prompt) => (
                  <PromptCard
                    key={prompt.id}
                    prompt={prompt}
                    onCopy={handleCopy}
                    isSaved={savedPromptIds.has(prompt.id)}
                    onSaveToggle={handleSaveToggle}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
