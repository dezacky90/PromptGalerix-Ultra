import { useEffect, useState, useCallback } from 'react';
import { Plus, CreditCard as Edit, Trash2, GripVertical, Eye, EyeOff, Upload, X, Save, Image as ImageIcon, ArrowUp, ArrowDown, Clock, Zap } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getStoredSessionToken } from '../lib/adminAuth';
import { AdminLayout } from '../components/AdminLayout';

type ProTool = {
  id: string;
  name: string;
  description: string;
  icon_name: string;
  color_from: string;
  color_to: string;
  image_url: string | null;
  size: 'small' | 'medium' | 'large';
  display_order: number;
  is_active: boolean;
  is_coming_soon: boolean;
  external_url: string | null;
  token_cost: number;
  created_at: string;
  updated_at: string;
};

const ICON_OPTIONS = [
  'Image', 'FileText', 'Video', 'MessageSquare', 'Code', 'Music',
  'Palette', 'Brain', 'Wand2', 'Layers', 'Zap', 'Sparkles',
  'Camera', 'Mic', 'Globe', 'Search', 'Shield', 'Star',
];

const SIZE_OPTIONS = [
  { value: 'small', label: 'Small (1x1)' },
  { value: 'medium', label: 'Medium (2x1)' },
  { value: 'large', label: 'Large (2x2)' },
];

const COLOR_OPTIONS = [
  { from: 'from-rose-500', to: 'to-orange-500', label: 'Rose-Orange' },
  { from: 'from-blue-500', to: 'to-cyan-500', label: 'Blue-Cyan' },
  { from: 'from-emerald-500', to: 'to-teal-500', label: 'Emerald-Teal' },
  { from: 'from-sky-500', to: 'to-blue-600', label: 'Sky-Blue' },
  { from: 'from-gray-700', to: 'to-gray-900', label: 'Gray-Dark' },
  { from: 'from-amber-500', to: 'to-orange-600', label: 'Amber-Orange' },
  { from: 'from-pink-500', to: 'to-rose-600', label: 'Pink-Rose' },
  { from: 'from-cyan-500', to: 'to-blue-500', label: 'Cyan-Blue' },
  { from: 'from-teal-500', to: 'to-emerald-600', label: 'Teal-Emerald' },
  { from: 'from-orange-500', to: 'to-red-500', label: 'Orange-Red' },
];

const emptyTool: Omit<ProTool, 'id' | 'created_at' | 'updated_at'> = {
  name: '',
  description: '',
  icon_name: 'Zap',
  color_from: 'from-blue-500',
  color_to: 'to-cyan-500',
  image_url: null,
  size: 'small',
  display_order: 0,
  is_active: true,
  is_coming_soon: true,
  external_url: null,
  token_cost: 0,
};

export function ProToolsManagement() {
  const [tools, setTools] = useState<ProTool[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editingTool, setEditingTool] = useState<ProTool | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState(emptyTool);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const fetchTools = useCallback(async () => {
    const { data, error } = await supabase
      .from('pro_tools')
      .select('*')
      .order('display_order', { ascending: true });

    if (error) {
      console.error('Error fetching pro tools:', error);
    } else if (data) {
      setTools(data);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchTools();
  }, [fetchTools]);

  function showNotification(message: string, type: 'success' | 'error') {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  }

  function handleRefresh() {
    setRefreshing(true);
    fetchTools();
  }

  function openCreateForm() {
    setEditingTool(null);
    setFormData({ ...emptyTool, display_order: tools.length + 1 });
    setImageFile(null);
    setImagePreview(null);
    setIsCreating(true);
  }

  function openEditForm(tool: ProTool) {
    setIsCreating(false);
    setEditingTool(tool);
    setFormData({
      name: tool.name,
      description: tool.description,
      icon_name: tool.icon_name,
      color_from: tool.color_from,
      color_to: tool.color_to,
      image_url: tool.image_url,
      size: tool.size,
      display_order: tool.display_order,
      is_active: tool.is_active,
      is_coming_soon: tool.is_coming_soon,
      external_url: tool.external_url,
      token_cost: tool.token_cost ?? 0,
    });
    setImageFile(null);
    setImagePreview(tool.image_url || null);
  }

  function closeForm() {
    setEditingTool(null);
    setIsCreating(false);
    setFormData(emptyTool);
    setImageFile(null);
    setImagePreview(null);
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showNotification('Image must be under 5MB', 'error');
      return;
    }

    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  }

  async function uploadImage(toolId: string): Promise<string | null> {
    if (!imageFile) return formData.image_url;

    setUploadingImage(true);
    const ext = imageFile.name.split('.').pop() || 'png';
    const timestamp = Date.now();
    const fileName = `${toolId}/cover_${timestamp}.${ext}`;

    try {
      const { data: existingFiles } = await supabase.storage
        .from('pro-tools')
        .list(toolId);

      if (existingFiles && existingFiles.length > 0) {
        const filesToRemove = existingFiles.map((f) => `${toolId}/${f.name}`);
        await supabase.storage.from('pro-tools').remove(filesToRemove);
      }
    } catch (err) {
      console.error('Error cleaning old images:', err);
    }

    const { error: uploadError } = await supabase.storage
      .from('pro-tools')
      .upload(fileName, imageFile, { cacheControl: '3600', upsert: true });

    setUploadingImage(false);

    if (uploadError) {
      console.error('Upload error:', uploadError);
      showNotification('Failed to upload image: ' + uploadError.message, 'error');
      return formData.image_url;
    }

    const { data: urlData } = supabase.storage
      .from('pro-tools')
      .getPublicUrl(fileName);

    return urlData.publicUrl;
  }

  async function handleSave() {
    if (!formData.name.trim()) {
      showNotification('Tool name is required', 'error');
      return;
    }

    const sessionToken = getStoredSessionToken();
    if (!sessionToken) {
      showNotification('Admin session expired. Please log in again.', 'error');
      return;
    }

    setSaving(true);

    if (isCreating) {
      const { data: newTool, error } = await supabase
        .from('pro_tools')
        .insert({
          name: formData.name,
          description: formData.description,
          icon_name: formData.icon_name,
          color_from: formData.color_from,
          color_to: formData.color_to,
          size: formData.size,
          display_order: formData.display_order,
          is_active: formData.is_active,
          is_coming_soon: formData.is_coming_soon,
          external_url: formData.external_url || null,
          token_cost: formData.token_cost,
        })
        .select()
        .maybeSingle();

      if (error || !newTool) {
        showNotification('Failed to create tool', 'error');
        setSaving(false);
        return;
      }

      if (imageFile) {
        const imageUrl = await uploadImage(newTool.id);
        if (imageUrl) {
          const { error: imgError } = await supabase.rpc('admin_update_pro_tool', {
            p_session_token: sessionToken,
            p_tool_id: newTool.id,
            p_image_url: imageUrl,
          });
          if (imgError) {
            console.error('Failed to save image URL:', imgError);
            showNotification('Tool created but image failed to save', 'error');
            setSaving(false);
            closeForm();
            fetchTools();
            return;
          }
        }
      }

      showNotification('Tool created successfully', 'success');
    } else if (editingTool) {
      let imageUrl = formData.image_url;
      if (imageFile) {
        const uploaded = await uploadImage(editingTool.id);
        if (uploaded) imageUrl = uploaded;
      }

      const { data: rpcResult, error } = await supabase.rpc('admin_update_pro_tool', {
        p_session_token: sessionToken,
        p_tool_id: editingTool.id,
        p_name: formData.name,
        p_description: formData.description,
        p_icon_name: formData.icon_name,
        p_color_from: formData.color_from,
        p_color_to: formData.color_to,
        p_image_url: imageUrl,
        p_size: formData.size,
        p_display_order: formData.display_order,
        p_is_active: formData.is_active,
        p_is_coming_soon: formData.is_coming_soon,
        p_external_url: formData.external_url || null,
        p_token_cost: formData.token_cost,
      });

      if (error) {
        console.error('Update tool error:', error);
        showNotification('Failed to update tool: ' + error.message, 'error');
        setSaving(false);
        return;
      }

      if (rpcResult && rpcResult.length > 0 && !rpcResult[0].success) {
        showNotification(rpcResult[0].message || 'Failed to update tool', 'error');
        setSaving(false);
        return;
      }

      showNotification('Tool updated successfully', 'success');
    }

    setSaving(false);
    closeForm();
    fetchTools();
  }

  async function handleDelete(id: string) {
    setDeletingId(id);

    const { error } = await supabase
      .from('pro_tools')
      .delete()
      .eq('id', id);

    if (error) {
      showNotification('Failed to delete tool', 'error');
    } else {
      showNotification('Tool deleted', 'success');
      fetchTools();
    }

    setDeletingId(null);
  }

  async function handleToggleActive(tool: ProTool) {
    const { error } = await supabase
      .from('pro_tools')
      .update({ is_active: !tool.is_active, updated_at: new Date().toISOString() })
      .eq('id', tool.id);

    if (error) {
      showNotification('Failed to update visibility', 'error');
    } else {
      fetchTools();
    }
  }

  async function handleMoveOrder(tool: ProTool, direction: 'up' | 'down') {
    const idx = tools.findIndex((t) => t.id === tool.id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= tools.length) return;

    const other = tools[swapIdx];
    await Promise.all([
      supabase.from('pro_tools').update({ display_order: other.display_order }).eq('id', tool.id),
      supabase.from('pro_tools').update({ display_order: tool.display_order }).eq('id', other.id),
    ]);

    fetchTools();
  }

  const isFormOpen = isCreating || editingTool !== null;

  return (
    <AdminLayout
      title="Pro Tools"
      breadcrumb="Management"
      onRefresh={handleRefresh}
      refreshing={refreshing}
    >
      {notification && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
          notification.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
        } animate-slide-in`}>
          {notification.message}
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Pro AI Tools</h2>
          <p className="text-sm text-gray-500 mt-1">{tools.length} tools configured</p>
        </div>
        <button
          onClick={openCreateForm}
          className="flex items-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl font-medium text-sm hover:bg-gray-800 transition-colors shadow-sm"
        >
          <Plus size={16} />
          Add Tool
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-4 animate-pulse">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-gray-200 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-gray-200 rounded w-1/3" />
                  <div className="h-3 bg-gray-100 rounded w-2/3" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {tools.map((tool, idx) => (
            <div
              key={tool.id}
              className={`bg-white rounded-xl border border-gray-200 p-4 transition hover:shadow-sm ${
                !tool.is_active ? 'opacity-50' : ''
              }`}
            >
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="flex flex-col gap-1 flex-shrink-0">
                  <button
                    onClick={() => handleMoveOrder(tool, 'up')}
                    disabled={idx === 0}
                    className="p-1 text-gray-300 hover:text-gray-600 disabled:opacity-30 transition-colors"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    onClick={() => handleMoveOrder(tool, 'down')}
                    disabled={idx === tools.length - 1}
                    className="p-1 text-gray-300 hover:text-gray-600 disabled:opacity-30 transition-colors"
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>

                {tool.image_url ? (
                  <img
                    src={tool.image_url}
                    alt={tool.name}
                    className="w-12 h-12 rounded-xl object-cover flex-shrink-0"
                  />
                ) : (
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${tool.color_from} ${tool.color_to} flex items-center justify-center flex-shrink-0`}>
                    <Zap size={20} className="text-white" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-gray-900 text-sm truncate">{tool.name}</h3>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                      tool.size === 'large'
                        ? 'bg-blue-50 text-blue-600'
                        : tool.size === 'medium'
                        ? 'bg-amber-50 text-amber-600'
                        : 'bg-gray-50 text-gray-600'
                    }`}>
                      {tool.size}
                    </span>
                    {tool.is_coming_soon && (
                      <span className="text-[10px] px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full font-medium flex items-center gap-1">
                        <Clock size={10} />
                        Soon
                      </span>
                    )}
                    {(tool.token_cost ?? 0) > 0 && (
                      <span className="text-[10px] px-2 py-0.5 bg-amber-50 text-amber-600 rounded-full font-medium flex items-center gap-1">
                        <Zap size={10} />
                        {tool.token_cost} tkn
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">{tool.description}</p>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    onClick={() => handleToggleActive(tool)}
                    className={`p-2 rounded-lg transition-colors ${
                      tool.is_active
                        ? 'text-emerald-600 hover:bg-emerald-50'
                        : 'text-gray-400 hover:bg-gray-100'
                    }`}
                    title={tool.is_active ? 'Hide' : 'Show'}
                  >
                    {tool.is_active ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                  <button
                    onClick={() => openEditForm(tool)}
                    className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    onClick={() => handleDelete(tool.id)}
                    disabled={deletingId === tool.id}
                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}

          {tools.length === 0 && (
            <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
              <Zap className="mx-auto text-gray-300 mb-3" size={48} />
              <p className="text-gray-500 font-medium">No tools yet</p>
              <p className="text-gray-400 text-sm mt-1">Add your first AI tool above</p>
            </div>
          )}
        </div>
      )}

      {isFormOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center overflow-y-auto py-8 px-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg animate-slide-in">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <h3 className="font-bold text-gray-900">
                {isCreating ? 'Add New Tool' : 'Edit Tool'}
              </h3>
              <button
                onClick={closeForm}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  placeholder="AI Image Generator"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none resize-none"
                  placeholder="Create stunning visuals from text prompts"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Image</label>
                {imagePreview ? (
                  <div className="relative w-full h-40 rounded-xl overflow-hidden border border-gray-200">
                    <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                    <button
                      onClick={() => {
                        setImageFile(null);
                        setImagePreview(null);
                        setFormData({ ...formData, image_url: null });
                      }}
                      className="absolute top-2 right-2 p-1.5 bg-black/60 text-white rounded-lg hover:bg-black/80 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-blue-400 hover:bg-blue-50/50 transition">
                    <Upload size={24} className="text-gray-400 mb-2" />
                    <span className="text-sm text-gray-500">Click to upload</span>
                    <span className="text-xs text-gray-400 mt-1">Max 5MB</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Size</label>
                  <select
                    value={formData.size}
                    onChange={(e) => setFormData({ ...formData, size: e.target.value as ProTool['size'] })}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    {SIZE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Order</label>
                  <input
                    type="number"
                    value={formData.display_order}
                    onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Icon</label>
                <select
                  value={formData.icon_name}
                  onChange={(e) => setFormData({ ...formData, icon_name: e.target.value })}
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                >
                  {ICON_OPTIONS.map((icon) => (
                    <option key={icon} value={icon}>{icon}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Color Gradient</label>
                <div className="grid grid-cols-5 gap-2">
                  {COLOR_OPTIONS.map((color) => (
                    <button
                      key={color.label}
                      onClick={() => setFormData({ ...formData, color_from: color.from, color_to: color.to })}
                      className={`h-10 rounded-lg bg-gradient-to-br ${color.from} ${color.to} transition ${
                        formData.color_from === color.from && formData.color_to === color.to
                          ? 'ring-2 ring-offset-2 ring-gray-900 scale-110'
                          : 'hover:scale-105'
                      }`}
                      title={color.label}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">External URL (optional)</label>
                <input
                  type="url"
                  value={formData.external_url || ''}
                  onChange={(e) => setFormData({ ...formData, external_url: e.target.value || null })}
                  className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  placeholder="https://..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Token Cost per Use
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                    <Zap size={14} className="text-amber-500" />
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={formData.token_cost}
                    onChange={(e) => setFormData({ ...formData, token_cost: Math.max(0, parseInt(e.target.value) || 0) })}
                    className="w-full pl-8 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                    placeholder="0"
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">Set to 0 if no token cost applies</p>
              </div>

              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">Active</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_coming_soon}
                    onChange={(e) => setFormData({ ...formData, is_coming_soon: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">Coming Soon</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 p-5 border-t border-gray-100">
              <button
                onClick={closeForm}
                className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || uploadingImage}
                className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl font-medium text-sm hover:bg-gray-800 transition-colors disabled:opacity-50 shadow-sm"
              >
                <Save size={16} />
                {saving ? 'Saving...' : isCreating ? 'Create' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
