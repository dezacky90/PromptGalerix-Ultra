import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ImageIcon, Plus, Edit, Trash2, Eye, Heart, Lock, Globe,
  ArrowLeft, Grid, Settings, Share2
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { PremiumFeatureGuard } from '../components/PremiumFeatureGuard';

interface Gallery {
  id: string;
  name: string;
  description: string;
  slug: string;
  cover_image_url: string | null;
  is_public: boolean;
  is_featured: boolean;
  view_count: number;
  like_count: number;
  prompt_count: number;
  created_at: string;
}

export default function MyGallerix() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [galleries, setGalleries] = useState<Gallery[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGalleryName, setNewGalleryName] = useState('');
  const [newGalleryDescription, setNewGalleryDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (user) {
      loadGalleries();
    }
  }, [user]);

  async function loadGalleries() {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('user_galleries')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (data) {
        setGalleries(data);
      }
    } catch (error) {
      console.error('Error loading galleries:', error);
    } finally {
      setLoading(false);
    }
  }

  async function createGallery() {
    if (!user || !newGalleryName.trim()) return;

    setCreating(true);

    try {
      const slug = newGalleryName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        + '-' + Date.now();

      const { data, error } = await supabase
        .from('user_galleries')
        .insert({
          user_id: user.id,
          name: newGalleryName.trim(),
          description: newGalleryDescription.trim(),
          slug,
          is_public: isPublic,
        })
        .select()
        .single();

      if (error) throw error;

      if (data) {
        setGalleries([data, ...galleries]);
        setShowCreateModal(false);
        setNewGalleryName('');
        setNewGalleryDescription('');
        setIsPublic(false);
      }
    } catch (error) {
      console.error('Error creating gallery:', error);
      alert('Failed to create gallery. Please try again.');
    } finally {
      setCreating(false);
    }
  }

  async function deleteGallery(galleryId: string) {
    if (!confirm('Are you sure you want to delete this gallery? This action cannot be undone.')) {
      return;
    }

    try {
      const { error } = await supabase
        .from('user_galleries')
        .delete()
        .eq('id', galleryId);

      if (error) throw error;

      setGalleries(galleries.filter(g => g.id !== galleryId));
    } catch (error) {
      console.error('Error deleting gallery:', error);
      alert('Failed to delete gallery. Please try again.');
    }
  }

  async function toggleVisibility(galleryId: string, currentVisibility: boolean) {
    try {
      const { error } = await supabase
        .from('user_galleries')
        .update({ is_public: !currentVisibility })
        .eq('id', galleryId);

      if (error) throw error;

      setGalleries(galleries.map(g =>
        g.id === galleryId ? { ...g, is_public: !currentVisibility } : g
      ));
    } catch (error) {
      console.error('Error updating visibility:', error);
    }
  }

  if (!user) {
    navigate('/login');
    return null;
  }

  return (
    <PremiumFeatureGuard feature="my_gallerix">
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 pb-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <button
            onClick={() => navigate(-1)}
            className="mb-6 flex items-center text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 mr-2" />
            Back
          </button>

          <div className="flex items-center justify-between mb-8">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center shadow-lg">
                  <ImageIcon className="text-white" size={24} />
                </div>
                <h1 className="text-3xl font-bold text-slate-900">My Gallerix</h1>
              </div>
              <p className="text-slate-600">Create and showcase your prompt collections</p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition hover:-translate-y-0.5"
            >
              <Plus size={20} />
              Create Gallery
            </button>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-600 border-t-transparent"></div>
            </div>
          ) : galleries.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-xl border border-slate-200">
              <Grid className="mx-auto text-slate-300 mb-4" size={64} />
              <h3 className="text-xl font-bold text-slate-900 mb-2">No Galleries Yet</h3>
              <p className="text-slate-600 mb-6">Create your first gallery to start organizing prompts</p>
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Plus size={20} />
                Create Your First Gallery
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {galleries.map((gallery) => (
                <div
                  key={gallery.id}
                  className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-lg transition-shadow"
                >
                  <div className="aspect-video bg-gradient-to-br from-blue-100 to-cyan-100 relative">
                    {gallery.cover_image_url ? (
                      <img
                        src={gallery.cover_image_url}
                        alt={gallery.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <ImageIcon className="text-blue-300" size={48} />
                      </div>
                    )}
                    <div className="absolute top-3 right-3 flex gap-2">
                      {gallery.is_public ? (
                        <span className="px-2 py-1 bg-green-500 text-white text-xs font-semibold rounded-full flex items-center gap-1">
                          <Globe size={12} />
                          Public
                        </span>
                      ) : (
                        <span className="px-2 py-1 bg-slate-500 text-white text-xs font-semibold rounded-full flex items-center gap-1">
                          <Lock size={12} />
                          Private
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-5">
                    <h3 className="text-lg font-bold text-slate-900 mb-2 line-clamp-1">
                      {gallery.name}
                    </h3>
                    <p className="text-sm text-slate-600 mb-4 line-clamp-2 h-10">
                      {gallery.description || 'No description'}
                    </p>

                    <div className="flex items-center gap-4 text-sm text-slate-600 mb-4">
                      <span className="flex items-center gap-1">
                        <Eye size={16} />
                        {gallery.view_count}
                      </span>
                      <span className="flex items-center gap-1">
                        <Heart size={16} />
                        {gallery.like_count}
                      </span>
                      <span className="flex items-center gap-1">
                        <Grid size={16} />
                        {gallery.prompt_count}
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => navigate(`/gallery/${gallery.slug}`)}
                        className="flex-1 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        View
                      </button>
                      <button
                        onClick={() => toggleVisibility(gallery.id, gallery.is_public)}
                        className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
                        title={gallery.is_public ? 'Make Private' : 'Make Public'}
                      >
                        {gallery.is_public ? <Lock size={18} /> : <Globe size={18} />}
                      </button>
                      <button
                        onClick={() => navigate(`/gallery/${gallery.slug}/edit`)}
                        className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
                        title="Edit Gallery"
                      >
                        <Settings size={18} />
                      </button>
                      <button
                        onClick={() => deleteGallery(gallery.id)}
                        className="px-4 py-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
                        title="Delete Gallery"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {showCreateModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-6">
              <h2 className="text-xl font-bold text-slate-900 mb-4">Create New Gallery</h2>

              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Gallery Name
                  </label>
                  <input
                    type="text"
                    value={newGalleryName}
                    onChange={(e) => setNewGalleryName(e.target.value)}
                    placeholder="e.g., Marketing Prompts"
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Description (Optional)
                  </label>
                  <textarea
                    value={newGalleryDescription}
                    onChange={(e) => setNewGalleryDescription(e.target.value)}
                    placeholder="Describe your gallery..."
                    rows={3}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    id="is-public"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                  <label htmlFor="is-public" className="text-sm text-slate-700">
                    Make this gallery public
                  </label>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2 bg-slate-100 text-slate-700 font-semibold rounded-lg hover:bg-slate-200 transition-colors"
                  disabled={creating}
                >
                  Cancel
                </button>
                <button
                  onClick={createGallery}
                  disabled={!newGalleryName.trim() || creating}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creating ? 'Creating...' : 'Create Gallery'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PremiumFeatureGuard>
  );
}
