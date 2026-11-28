import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart, Loader, Search, Filter, Play, Clock, Lock, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { VideoDetailModal } from '../components/VideoDetailModal';

import { tr } from '../lib/i18n';
interface BookmarkedVideo {
  id: string;
  bookmarked_at: string;
  learning_content: {
    id: string;
    title: string;
    description: string;
    content: string;
    category: string;
    video_url?: string;
    video_thumbnail_url?: string;
    duration_minutes?: number;
    difficulty_level?: string;
    is_locked?: boolean;
    icon_type: 'book' | 'lightbulb' | 'sparkles';
    created_at: string;
  };
  bookmark_count?: number;
}

export default function MyVideoCourses() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [bookmarkedVideos, setBookmarkedVideos] = useState<BookmarkedVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedVideo, setSelectedVideo] = useState<any>(null);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }
    loadBookmarkedVideos();
  }, [user, navigate]);

  async function loadBookmarkedVideos() {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('user_bookmarks')
        .select(`
          id,
          bookmarked_at,
          learning_content:learning_content (
            id,
            title,
            description,
            content,
            category,
            video_url,
            video_thumbnail_url,
            duration_minutes,
            difficulty_level,
            is_locked,
            icon_type,
            created_at
          )
        `)
        .eq('user_id', user.id)
        .order('bookmarked_at', { ascending: false });

      if (error) throw error;

      if (data) {
        const videosWithCounts = await Promise.all(
          data.map(async (bookmark) => {
            const { count } = await supabase
              .from('user_bookmarks')
              .select('*', { count: 'exact', head: true })
              .eq('content_id', bookmark.learning_content.id);

            return {
              ...bookmark,
              bookmark_count: count || 0
            };
          })
        );

        setBookmarkedVideos(videosWithCounts);
      }
    } catch (error) {
      console.error('Error loading bookmarked videos:', error);
    } finally {
      setLoading(false);
    }
  }

  function handleRemoveBookmark(videoId: string) {
    setBookmarkedVideos(prev => prev.filter(bv => bv.learning_content.id !== videoId));
  }

  const filteredVideos = bookmarkedVideos.filter(bv => {
    const matchesSearch = bv.learning_content.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         bv.learning_content.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || bv.learning_content.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const categories = ['all', ...Array.from(new Set(bookmarkedVideos.map(bv => bv.learning_content.category)))];

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24">
        <div className="flex items-center gap-4 mb-6">
          <button
            onClick={() => navigate('/profile')}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors text-gray-700"
          >
            <ArrowLeft size={24} />
          </button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">{tr('Kursus video saya')}</h1>
            <p className="text-gray-500 text-sm">{tr('Video pembelajaran yang anda simpan')}</p>
          </div>
        </div>

        <div className="mb-6 space-y-4">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder={tr('Search bookmarked videos...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-2.5 bg-white border border-gray-200 rounded-full text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-200"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setSelectedCategory(category)}
                className={`h-8 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap border transition-colors ${
                  selectedCategory === category
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                }`}
              >
                {category === 'all' ? tr('Semua') : category}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-20">
            <Loader className="animate-spin text-gray-400" size={32} />
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 bg-white border border-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Heart size={28} className="text-gray-300" />
            </div>
            <h3 className="text-base font-semibold text-gray-900 mb-1">{tr('Belum ada video disimpan')}</h3>
            <p className="text-sm text-gray-500 mb-6">
              {searchQuery || selectedCategory !== 'all'
                ? tr('No videos match your filters')
                : tr('Start bookmarking videos from the Learning page')}
            </p>
            <button
              onClick={() => navigate('/learning')}
              className="h-10 px-5 bg-gray-900 text-white rounded-full text-sm font-medium hover:bg-gray-800 transition-colors"
            >
              {tr('Browse Videos')}
            </button>
          </div>
        ) : (
          <>
            <div className="mb-4 text-sm text-gray-500">
              {filteredVideos.length} video{filteredVideos.length !== 1 ? 's' : ''} found
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
              {filteredVideos.map((bv) => (
                <button
                  key={bv.id}
                  onClick={() => setSelectedVideo(bv.learning_content)}
                  className="group relative bg-white rounded-2xl overflow-hidden border border-gray-100 hover:shadow-sm transition h-[280px] sm:h-[320px] text-left"
                >
                  <div className="relative h-36 sm:h-44 lg:h-48 bg-gradient-to-br from-blue-500 to-cyan-500">
                    {bv.learning_content.video_thumbnail_url ? (
                      <>
                        <img
                          src={bv.learning_content.video_thumbnail_url}
                          alt={bv.learning_content.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      </>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Play size={48} className="text-white/80" />
                      </div>
                    )}

                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition flex items-center justify-center">
                      <div className="w-16 h-16 bg-white/90 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition transform group-hover:scale-110">
                        <Play size={28} className="text-blue-600 ml-1" fill="currentColor" />
                      </div>
                    </div>

                    {bv.learning_content.is_locked && (
                      <div className="absolute top-2 left-2 px-2 py-1 sm:px-3 sm:py-1.5 bg-yellow-500/90 backdrop-blur-sm rounded-full flex items-center gap-1">
                        <Lock size={12} className="text-white" />
                        <span className="text-[10px] sm:text-xs font-bold text-white">Premium</span>
                      </div>
                    )}

                    {bv.learning_content.duration_minutes && (
                      <div className="absolute bottom-2 right-2 px-2 py-0.5 sm:px-2.5 sm:py-1 bg-black/70 backdrop-blur-sm rounded-lg flex items-center gap-1">
                        <Clock size={10} className="text-white" />
                        <span className="text-[10px] sm:text-xs font-semibold text-white">
                          {bv.learning_content.duration_minutes}m
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-1.5 sm:gap-2 mb-2">
                      <h3 className="text-sm sm:text-base font-bold text-gray-900 line-clamp-2 flex-1 leading-tight">
                        {bv.learning_content.title}
                      </h3>
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          await supabase
                            .from('user_bookmarks')
                            .delete()
                            .eq('id', bv.id);
                          handleRemoveBookmark(bv.learning_content.id);
                        }}
                        className="p-1.5 sm:p-2 hover:bg-pink-50 rounded-full transition-colors flex-shrink-0"
                      >
                        <Heart size={16} className="text-pink-500" fill="currentColor" />
                      </button>
                    </div>

                    <p className="text-xs sm:text-sm text-gray-600 line-clamp-2 mb-2 sm:mb-3 leading-snug">
                      {bv.learning_content.description}
                    </p>

                    <div className="flex items-center gap-2">
                      {bv.learning_content.duration_minutes && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 bg-gray-100 rounded-lg">
                          <Clock size={12} className="text-gray-600" />
                          <span className="text-[10px] sm:text-xs font-semibold text-gray-700">
                            {bv.learning_content.duration_minutes}m
                          </span>
                        </div>
                      )}
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 bg-gray-100 rounded-lg">
                        <Users size={12} className="text-gray-600" />
                        <span className="text-[10px] sm:text-xs font-semibold text-gray-700">
                          {bv.bookmark_count || 0}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {selectedVideo && (
        <VideoDetailModal
          id={selectedVideo.id}
          title={selectedVideo.title}
          description={selectedVideo.description}
          content={selectedVideo.content}
          videoUrl={selectedVideo.video_url}
          thumbnailUrl={selectedVideo.video_thumbnail_url}
          duration={selectedVideo.duration_minutes}
          difficulty={selectedVideo.difficulty_level}
          category={selectedVideo.category}
          isBookmarked={true}
          onClose={() => setSelectedVideo(null)}
          onToggleBookmark={async () => {
            await supabase
              .from('user_bookmarks')
              .delete()
              .eq('user_id', user?.id)
              .eq('learning_content_id', selectedVideo.id);
            handleRemoveBookmark(selectedVideo.id);
            setSelectedVideo(null);
          }}
        />
      )}
    </div>
  );
}
