import { useState, useEffect } from 'react';
import { Plus, Video, Pencil as Edit2, Trash2, GraduationCap, X, FolderPlus, ChevronDown, Upload, Image as ImageIcon, Lock, Tag, Check, Search, Clock, Award, Eye, EyeOff, Layers, PlayCircle, Loader2, BookOpen } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { ConfirmModal } from '../components/ConfirmModal';
import { SuccessNotification } from '../components/SuccessNotification';
import AlertModal from '../components/AlertModal';
import { ContentLockConfirmModal } from '../components/ContentLockConfirmModal';
import { supabase } from '../lib/supabase';
import { getStoredSessionToken } from '../lib/adminAuth';
import { tierName } from '../lib/tierAccess';
import { extractYouTubeVideoId, getYouTubeThumbnailUrl, extractVimeoVideoId, getVimeoThumbnailUrl, isValidVideoUrl, getVideoType, getYouTubeEmbedUrl, getVimeoEmbedUrl } from '../utils/youtubeHelpers';
import { checkVimeoEmbedPermissions } from '../utils/vimeoHelpers';

interface CourseSeries {
  id: string;
  title: string;
  description: string;
  category: string;
  cover_image_url: string | null;
  is_published: boolean;
  order_index: number;
  created_at: string;
  updated_at: string;
}

interface LearningContent {
  id: string;
  title: string;
  description: string;
  content: string;
  category: string;
  video_url: string | null;
  video_thumbnail_url: string | null;
  duration_minutes: number | null;
  difficulty_level: string | null;
  series_id: string | null;
  course_number: number;
  order_index: number;
  created_at: string;
  is_locked: boolean;
  is_published: boolean;
  required_tier?: string | null;
}

export function LearningManagement() {
  const [series, setSeries] = useState<CourseSeries[]>([]);
  const [courses, setCourses] = useState<LearningContent[]>([]);
  const [categories, setCategories] = useState<string[]>(['Beginner', 'Intermediate', 'Advanced', 'Tips', 'Best Practices', 'General']);
  const [loading, setLoading] = useState(true);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showSeriesForm, setShowSeriesForm] = useState(false);
  const [editingCourse, setEditingCourse] = useState<LearningContent | null>(null);
  const [expandedSeries, setExpandedSeries] = useState<Set<string>>(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'course' | 'series'; id: string; title: string } | null>(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [seriesFormErrors, setSeriesFormErrors] = useState({ title: false, description: false });
  const [alert, setAlert] = useState<{ title?: string; message: string } | null>(null);
  const [lockingContent, setLockingContent] = useState<LearningContent | null>(null);
  const [lockLoading, setLockLoading] = useState(false);
  const [courseForm, setCourseForm] = useState({
    title: '',
    description: '',
    content: '',
    category: 'Beginner',
    video_url: '',
    duration_minutes: '',
    difficulty_level: 'Beginner',
    series_id: '',
    is_published: true,
  });
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState('');
  const [uploadedThumbnailUrl, setUploadedThumbnailUrl] = useState('');
  const [seriesForm, setSeriesForm] = useState({
    title: '',
    description: '',
    category: 'General',
    is_published: true,
  });
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [editingSeries, setEditingSeries] = useState<CourseSeries | null>(null);
  const [completions, setCompletions] = useState<Record<string, number>>({});
  const [learnStats, setLearnStats] = useState({ completions: 0, avgRate: 0, hours: 0 });
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [savingCourse, setSavingCourse] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    await Promise.all([loadSeries(), loadCourses(), loadCategories(), loadStats()]);
    setLoading(false);
  }

  async function loadStats() {
    const [popularRes, totalRes, rateRes, hoursRes] = await Promise.all([
      supabase.rpc('get_popular_courses', { limit_count: 500 }),
      supabase.rpc('get_total_course_completions'),
      supabase.rpc('get_average_completion_rate'),
      supabase.rpc('get_total_learning_hours'),
    ]);
    const map: Record<string, number> = {};
    ((popularRes.data as { content_id: string; completion_count: number }[]) || []).forEach((r) => {
      map[r.content_id] = Number(r.completion_count) || 0;
    });
    setCompletions(map);
    setLearnStats({
      completions: Number(totalRes.data) || 0,
      avgRate: Number(rateRes.data) || 0,
      hours: Number(hoursRes.data) || 0,
    });
  }

  async function loadCategories() {
    const { data } = await supabase
      .from('learning_categories')
      .select('name')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (data && data.length > 0) {
      setCategories(data.map(c => c.name));
    }
  }

  async function handleAddLearningCategory() {
    const name = newCatName.trim();
    if (!name) return;

    setSavingCat(true);
    const token = getStoredSessionToken();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const maxOrder = categories.length;

    const { data, error } = await supabase.rpc('admin_insert_learning_category', {
      p_session_token: token || '',
      p_name: name,
      p_slug: slug,
      p_display_order: maxOrder + 1,
    });

    if (error) {
      setAlert({ message: 'Gagal menambah kategori' });
    } else if (data && !data.success) {
      setAlert({ message: data.message || 'Gagal menambah kategori' });
    } else {
      setNewCatName('');
      setSuccessMessage('Kategori berjaya ditambah!');
      setShowSuccess(true);
      await loadCategories();
    }
    setSavingCat(false);
  }

  async function handleDeleteLearningCategory(name: string) {
    if (!confirm(`Padam kategori "${name}"?`)) return;
    const token = getStoredSessionToken();

    const { data: catData } = await supabase
      .from('learning_categories')
      .select('id')
      .eq('name', name)
      .single();

    if (!catData) return;

    const { data, error } = await supabase.rpc('admin_delete_learning_category', {
      p_session_token: token || '',
      p_category_id: catData.id,
    });

    if (error || (data && !data.success)) {
      setAlert({ message: 'Gagal memadam kategori' });
    } else {
      setSuccessMessage('Kategori berjaya dipadam');
      setShowSuccess(true);
      await loadCategories();
    }
  }

  async function loadSeries() {
    const { data } = await supabase
      .from('course_series')
      .select('*')
      .order('order_index', { ascending: true });

    if (data) {
      setSeries(data);
    }
  }

  async function loadCourses() {
    const { data } = await supabase
      .from('learning_content')
      .select('*')
      .order('order_index', { ascending: true });

    if (data) {
      setCourses(data);
    }
  }

  async function handleSaveCourse() {
    if (savingCourse) return;
    setSavingCourse(true);
    try { await saveCourseInner(); } finally { setSavingCourse(false); }
  }

  async function saveCourseInner() {
    if (!courseForm.title || !courseForm.description) {
      setAlert({ title: 'Maklumat belum lengkap', message: 'Sila isi tajuk dan penerangan kursus.' });
      return;
    }

    const trimmedVideoUrl = courseForm.video_url.trim();
    if (trimmedVideoUrl && !isValidVideoUrl(trimmedVideoUrl)) {
      setAlert({
        title: 'Invalid Video URL',
        message: 'Please enter a valid YouTube or Vimeo URL.\n\nYouTube examples:\n• https://www.youtube.com/watch?v=VIDEO_ID\n• https://youtu.be/VIDEO_ID\n• https://www.youtube.com/shorts/VIDEO_ID\n\nVimeo examples:\n• https://vimeo.com/VIDEO_ID\n• https://vimeo.com/video/VIDEO_ID'
      });
      return;
    }

    let videoId = null;
    let thumbnailUrl = null;

    if (trimmedVideoUrl) {
      const videoType = getVideoType(trimmedVideoUrl);

      if (videoType === 'youtube') {
        videoId = extractYouTubeVideoId(trimmedVideoUrl);
        if (videoId) {
          thumbnailUrl = getYouTubeThumbnailUrl(videoId, 'hq');
        }
      } else if (videoType === 'vimeo') {
        videoId = extractVimeoVideoId(trimmedVideoUrl);
        if (videoId) {
          const embedCheck = await checkVimeoEmbedPermissions(videoId);

          if (!embedCheck.canEmbed) {
            setAlert({
              title: 'Vimeo Embed Issue',
              message: `Warning: ${embedCheck.error || 'This video may not be embeddable'}\n\nThe video URL has been saved, but users may need to watch it directly on Vimeo. Consider:\n• Making the video public if it's private\n• Enabling embedding in Vimeo video settings\n• Using a different video platform like YouTube`
            });
          } else if (embedCheck.data?.thumbnail_url) {
            thumbnailUrl = embedCheck.data.thumbnail_url;
          } else {
            thumbnailUrl = getVimeoThumbnailUrl(videoId);
          }
        }
      }
    }

    const trimmedContent = courseForm.content?.trim() || '';

    const courseData = {
      title: courseForm.title.trim(),
      description: courseForm.description.trim(),
      content: trimmedContent || courseForm.description.trim(),
      category: courseForm.category,
      video_url: uploadedVideoUrl || trimmedVideoUrl || null,
      video_thumbnail_url: uploadedThumbnailUrl || thumbnailUrl,
      duration_minutes: courseForm.duration_minutes ? parseInt(courseForm.duration_minutes) : null,
      difficulty_level: courseForm.difficulty_level,
      series_id: courseForm.series_id || null,
      is_published: courseForm.is_published,
      icon_type: 'book',
    };

    if (editingCourse) {
      const { data, error } = await supabase
        .from('learning_content')
        .update(courseData)
        .eq('id', editingCourse.id)
        .select()
        .single();

      if (error) {
        console.error('Error updating course:', error);
        setAlert({ title: 'Gagal kemas kini', message: 'Kursus tidak dapat dikemas kini. Sila cuba lagi.' });
        return;
      }

      // Update local state immediately
      if (data) {
        setCourses((prev) =>
          prev.map((c) => (c.id === editingCourse.id ? data : c))
        );
      }
    } else {
      const { data, error } = await supabase
        .from('learning_content')
        .insert(courseData)
        .select()
        .single();

      if (error) {
        console.error('Error creating course:', error);
        setAlert({ title: 'Gagal dicipta', message: 'Kursus baharu tidak dapat ditambah. Sila cuba lagi.' });
        return;
      }

      // Add to local state immediately
      if (data) {
        setCourses((prev) => [data, ...prev]);
      }
    }

    resetCourseForm();
    setSuccessMessage(editingCourse ? 'Kursus dikemas kini' : 'Kursus baru ditambah');
    setShowSuccess(true);
  }

  async function handleSaveSeries() {
    const trimmedTitle = seriesForm.title.trim();
    const trimmedDescription = seriesForm.description.trim();

    setSeriesFormErrors({
      title: !trimmedTitle,
      description: !trimmedDescription,
    });

    if (!trimmedTitle || !trimmedDescription) {
      setAlert({ title: 'Required Fields', message: 'Please fill in all required fields (Title and Description)' });
      return;
    }

    const seriesData = {
      title: trimmedTitle,
      description: trimmedDescription,
      category: seriesForm.category || 'General',
      is_published: seriesForm.is_published,
    };

    if (editingSeries) {
      const { error } = await supabase.from('course_series').update(seriesData).eq('id', editingSeries.id);
      if (error) {
        setAlert({ title: 'Gagal kemas kini', message: 'Siri tidak dapat dikemas kini. Sila cuba lagi.' });
        return;
      }
      setSeries((prev) => prev.map((x) => (x.id === editingSeries.id ? { ...x, ...seriesData } : x)));
      resetSeriesForm();
      setSuccessMessage('Siri dikemas kini');
      setShowSuccess(true);
      return;
    }

    const { data, error } = await supabase
      .from('course_series')
      .insert({ ...seriesData, order_index: series.length })
      .select()
      .single();

    if (error) {
      console.error('Error creating series:', error);
      setAlert({ title: 'Gagal mencipta', message: 'Siri baharu tidak dapat dicipta. Sila cuba lagi.' });
      return;
    }

    if (data) {
      setSeries((prev) => [...prev, data]);
      setExpandedSeries((prev) => new Set(prev).add(data.id));
    }

    resetSeriesForm();
    setSuccessMessage('Siri baru dicipta');
    setShowSuccess(true);
  }

  // Lock with a plan, change the plan of a locked lesson, or unlock it
  async function saveLock(lock: boolean, requiredTier?: string) {
    if (!lockingContent) return;
    setLockLoading(true);
    const { id, title } = lockingContent;
    try {
      const updates: Record<string, unknown> = lock
        ? { is_locked: true, required_tier: requiredTier || null, locked_at: new Date().toISOString() }
        : { is_locked: false, required_tier: null };
      let { error: updateError } = await supabase.from('learning_content').update(updates).eq('id', id);
      // Column not installed yet: still lock / unlock
      if (updateError && /required_tier/.test(updateError.message)) {
        delete updates.required_tier;
        ({ error: updateError } = await supabase.from('learning_content').update(updates).eq('id', id));
      }
      if (updateError) throw updateError;
      setLockingContent(null);
      await loadCourses();
      setSuccessMessage(lock ? `"${title}" dikunci untuk ${requiredTier ? requiredTier.charAt(0).toUpperCase() + requiredTier.slice(1) : 'ahli berbayar'}` : `"${title}" dibuka untuk semua`);
      setShowSuccess(true);
    } catch (error: any) {
      console.error('Error saving lock:', error);
      setAlert({ title: 'Gagal dikemas kini', message: 'Gagal mengubah kunci. Sila cuba lagi.' });
    } finally {
      setLockLoading(false);
    }
  }


  async function handleDeleteCourse() {
    if (!deleteConfirm || deleteConfirm.type !== 'course') return;

    const { error } = await supabase
      .from('learning_content')
      .delete()
      .eq('id', deleteConfirm.id);

    if (error) {
      console.error('Error deleting course:', error);
      setAlert({ title: 'Gagal dipadam', message: 'Kursus tidak dapat dipadam. Sila cuba lagi.' });
      setDeleteConfirm(null);
      return;
    }

    await loadCourses();
    setDeleteConfirm(null);
    setSuccessMessage('Course deleted successfully!');
    setShowSuccess(true);
  }

  async function handleDeleteSeries() {
    if (!deleteConfirm || deleteConfirm.type !== 'series') return;

    const { error } = await supabase
      .from('course_series')
      .delete()
      .eq('id', deleteConfirm.id);

    if (error) {
      console.error('Error deleting series:', error);
      setAlert({ title: 'Gagal dipadam', message: 'Siri tidak dapat dipadam. Sila cuba lagi.' });
      setDeleteConfirm(null);
      return;
    }

    await loadSeries();
    setDeleteConfirm(null);
    setSuccessMessage('Course series deleted successfully!');
    setShowSuccess(true);
  }

  function resetCourseForm() {
    setCourseForm({
      title: '',
      description: '',
      content: '',
      category: 'Beginner',
      video_url: '',
      duration_minutes: '',
      difficulty_level: 'Beginner',
      series_id: '',
    });
    setEditingCourse(null);
    setShowCourseForm(false);
    setUploadedVideoUrl('');
    setUploadedThumbnailUrl('');
    setPreviewPlaying(false);
  }

  function resetSeriesForm() {
    setSeriesForm({
      title: '',
      description: '',
      category: 'General',
      is_published: true,
    });
    setSeriesFormErrors({ title: false, description: false });
    setEditingSeries(null);
    setShowSeriesForm(false);
  }

  function handleEditSeries(sr: CourseSeries) {
    setSeriesForm({ title: sr.title, description: sr.description || '', category: sr.category || 'General', is_published: sr.is_published });
    setEditingSeries(sr);
    setShowSeriesForm(true);
  }

  async function togglePublish(sr: CourseSeries) {
    const next = !sr.is_published;
    setSeries((prev) => prev.map((x) => (x.id === sr.id ? { ...x, is_published: next } : x)));
    const { error } = await supabase.from('course_series').update({ is_published: next }).eq('id', sr.id);
    if (error) {
      setSeries((prev) => prev.map((x) => (x.id === sr.id ? { ...x, is_published: !next } : x)));
      setAlert({ title: 'Gagal kemas kini', message: 'Status siri tidak dapat dikemas kini. Sila cuba lagi.' });
      return;
    }
    setSuccessMessage(next ? `"${sr.title}" diterbitkan` : `"${sr.title}" dijadikan draf`);
    setShowSuccess(true);
  }

  function openNewCourse(seriesId = '') {
    resetCourseForm();
    setCourseForm((f) => ({ ...f, series_id: seriesId, category: categories.includes(f.category) ? f.category : categories[0] || f.category }));
    setShowCourseForm(true);
  }

  function handleEditCourse(course: LearningContent) {
    setCourseForm({
      title: course.title,
      description: course.description,
      content: course.content,
      category: course.category,
      video_url: course.video_url || '',
      duration_minutes: course.duration_minutes?.toString() || '',
      difficulty_level: (['Beginner', 'Intermediate', 'Advanced'].find((v) => v.toLowerCase() === (course.difficulty_level || '').toLowerCase()) || course.difficulty_level || 'Beginner'),
      series_id: course.series_id || '',
      is_published: course.is_published ?? true,
    });
    setUploadedVideoUrl(course.video_url || '');
    setUploadedThumbnailUrl(course.video_thumbnail_url || '');
    setEditingCourse(course);
    setShowCourseForm(true);
    setPreviewPlaying(false);
  }

  async function handleVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500 * 1024 * 1024) {
      setAlert({ title: 'Fail terlalu besar', message: 'Saiz video mestilah tidak melebihi 500MB.' });
      return;
    }

    setUploadingVideo(true);
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('learning-videos')
      .upload(filePath, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error('Error uploading course video:', uploadError);
      setAlert({ title: 'Gagal memuat naik video', message: 'Fail video tidak dapat dimuat naik. Sila cuba lagi.' });
      setUploadingVideo(false);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from('learning-videos')
      .getPublicUrl(filePath);

    setUploadedVideoUrl(publicUrl);
    setCourseForm({ ...courseForm, video_url: publicUrl });
    setUploadingVideo(false);
    setSuccessMessage('Video berjaya dimuat naik.');
    setShowSuccess(true);
  }

  async function handleThumbnailUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setAlert({ title: 'Fail terlalu besar', message: 'Saiz gambar mestilah tidak melebihi 5MB.' });
      return;
    }

    setUploadingThumbnail(true);
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('learning-thumbnails')
      .upload(filePath, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error('Error uploading course thumbnail:', uploadError);
      setAlert({ title: 'Gagal memuat naik gambar', message: 'Gambar thumbnail tidak dapat dimuat naik. Sila cuba lagi.' });
      setUploadingThumbnail(false);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from('learning-thumbnails')
      .getPublicUrl(filePath);

    setUploadedThumbnailUrl(publicUrl);
    setUploadingThumbnail(false);
    setSuccessMessage('Gambar thumbnail berjaya dimuat naik.');
    setShowSuccess(true);
  }

  function toggleSeries(seriesId: string) {
    setExpandedSeries((prev) => {
      const next = new Set(prev);
      if (next.has(seriesId)) {
        next.delete(seriesId);
      } else {
        next.add(seriesId);
      }
      return next;
    });
  }

  const LEVELS = [
    { v: 'Beginner', label: 'Asas', tone: 'bg-emerald-50 text-emerald-700' },
    { v: 'Intermediate', label: 'Pertengahan', tone: 'bg-amber-50 text-amber-700' },
    { v: 'Advanced', label: 'Lanjutan', tone: 'bg-gray-100 text-gray-700' },
  ];
  const levelMeta = (v: string | null) => LEVELS.find((l) => l.v.toLowerCase() === (v || '').toLowerCase()) || { v: v || '', label: v || '—', tone: 'bg-gray-100 text-gray-600' };

  const q = query.trim().toLowerCase();
  const matches = (c: LearningContent) =>
    (levelFilter === 'all' || (c.difficulty_level || '').toLowerCase() === levelFilter.toLowerCase()) &&
    (!q || c.title.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q));
  const filteredCourses = courses.filter(matches);
  const coursesBySeries = (id: string | null) =>
    filteredCourses.filter((c) => (c.series_id || null) === id).sort((a, b) => (a.course_number || a.order_index || 0) - (b.course_number || b.order_index || 0));
  const coursesWithoutSeries = coursesBySeries(null);
  const isFiltering = !!q || levelFilter !== 'all';

  const kpis = [
    { label: 'Kursus', value: courses.length, hint: `${series.length} siri`, icon: BookOpen },
    { label: 'Tiada video', value: courses.filter((c) => !c.video_url).length, hint: 'perlu dilengkapkan', icon: Video, warn: courses.some((c) => !c.video_url) },
    { label: 'Kursus selesai', value: learnStats.completions, hint: `purata siap ${Math.round(learnStats.avgRate)}%`, icon: Award },
    { label: 'Jam belajar', value: Math.round(learnStats.hours), hint: 'semua pelajar', icon: Clock },
  ];

  const fieldClass =
    'w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100 transition-shadow';
  const labelCls = 'block text-[13px] font-medium text-gray-700 mb-1.5';
  const chip = (active: boolean) =>
    `h-8 px-3 rounded-full text-[13px] border transition-colors ${active ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900'}`;

  const CourseRow = ({ course }: { course: LearningContent }) => {
    const lv = levelMeta(course.difficulty_level);
    const done = completions[course.id] || 0;
    return (
      <li className="group flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-gray-50 transition-colors">
        <button onClick={() => handleEditCourse(course)} className="relative w-16 h-10 sm:w-20 sm:h-12 rounded-lg overflow-hidden bg-gray-100 shrink-0">
          {course.video_thumbnail_url ? (
            <img src={course.video_thumbnail_url} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-gray-300"><Video size={16} /></span>
          )}
          {course.video_url && <PlayCircle size={16} className="absolute bottom-1 right-1 text-white drop-shadow" />}
        </button>
        <button onClick={() => handleEditCourse(course)} className="flex-1 min-w-0 text-left">
          <span className="flex items-center gap-2">
            {course.course_number ? <span className="text-xs text-gray-400 tabular-nums">{course.course_number}.</span> : null}
            <span className="text-sm font-medium text-gray-900 truncate">{course.title}</span>
            <span className={`inline-flex h-5 px-1.5 items-center rounded-md text-[10px] font-medium shrink-0 ${course.is_published ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {course.is_published ? 'Diterbitkan' : 'Draf'}
            </span>
            {course.is_locked && <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded shrink-0"><Lock size={10} /> {tierName(course.required_tier)}</span>}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-xs text-gray-400">
            <span className={`inline-flex h-5 px-1.5 items-center rounded-md text-[11px] font-medium ${lv.tone}`}>{lv.label}</span>
            {course.duration_minutes ? <span>{course.duration_minutes} min</span> : null}
            {!course.video_url && <span className="text-amber-600">Tiada video</span>}
          </span>
        </button>
        <span className="hidden sm:flex flex-col items-end w-20 shrink-0">
          <span className="text-sm font-semibold text-gray-900 tabular-nums">{done.toLocaleString('en-US')}</span>
          <span className="text-[11px] text-gray-400">selesai</span>
        </span>
        <div className="flex items-center gap-0.5 shrink-0 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={() => setLockingContent(course)} className={`hidden sm:flex w-8 h-8 rounded-lg items-center justify-center hover:bg-gray-100 ${course.is_locked ? 'text-amber-500' : 'text-gray-400 hover:text-gray-900'}`} title={course.is_locked ? `Dikunci: ${tierName(course.required_tier)} ke atas` : 'Kunci untuk pakej tertentu'}>
            <Lock size={15} />
          </button>
          <button onClick={() => handleEditCourse(course)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" title="Edit">
            <Edit2 size={15} />
          </button>
          <button onClick={() => setDeleteConfirm({ type: 'course', id: course.id, title: course.title })} className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-gray-400 hover:bg-red-50 hover:text-red-600" title="Padam">
            <Trash2 size={15} />
          </button>
        </div>
      </li>
    );
  };

  const seriesGroups = [
    ...series.map((sr) => ({ sr, list: coursesBySeries(sr.id) })),
  ].filter((g) => !isFiltering || g.list.length > 0);

  return (
    <AdminLayout title="Learning" breadcrumb="Kandungan" onRefresh={loadData} refreshing={loading}>
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Learning</h1>
            <p className="text-sm text-gray-500 mt-0.5">Susun siri, tambah video kursus dan pantau penyiapan pelajar.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => { resetSeriesForm(); setShowSeriesForm(true); }} className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50">
              <FolderPlus size={16} /> Siri baru
            </button>
            <button onClick={() => openNewCourse()} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">
              <Plus size={16} /> Kursus baru
            </button>
          </div>
        </div>

        {/* Monitor */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="rounded-2xl bg-white border border-gray-100 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] text-gray-500">{k.label}</span>
                  <Icon size={15} strokeWidth={1.75} className={k.warn ? 'text-amber-500' : 'text-gray-300'} />
                </div>
                <p className="text-2xl font-semibold text-gray-900 tabular-nums">{k.value.toLocaleString('en-US')}</p>
                <p className={`text-xs mt-0.5 ${k.warn ? 'text-amber-600' : 'text-gray-400'}`}>{k.hint}</p>
              </div>
            );
          })}
        </div>

        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row gap-2 mb-4">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari kursus..." className={`${fieldClass} h-10 pl-10`} />
          </div>
          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
            {[{ v: 'all', label: 'Semua tahap' }, ...LEVELS].map((l) => (
              <button key={l.v} onClick={() => setLevelFilter(l.v)} className={`${chip(levelFilter === l.v)} h-10 shrink-0`}>{l.label}</button>
            ))}
            <button onClick={() => setShowCategoryManager((v) => !v)} className={`${chip(showCategoryManager)} h-10 shrink-0 inline-flex items-center gap-1.5`}>
              <Tag size={14} /> Kategori
            </button>
          </div>
        </div>

        {/* Learning categories (compact) */}
        {showCategoryManager && (
          <div className="rounded-2xl bg-white border border-gray-100 p-4 mb-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-gray-900">Kategori learning</p>
              <button onClick={() => setShowCategoryManager(false)} className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900"><X size={15} /></button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <span key={c} className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full bg-gray-100 text-[13px] text-gray-700">
                  {c}
                  <button onClick={() => handleDeleteLearningCategory(c)} className="w-6 h-6 rounded-full flex items-center justify-center text-gray-400 hover:text-red-600" aria-label={`Padam ${c}`}><X size={12} /></button>
                </span>
              ))}
              <span className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full border border-dashed border-gray-300">
                <input
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddLearningCategory()}
                  placeholder="Kategori baru"
                  className="w-28 text-[13px] bg-transparent outline-none"
                />
                <button onClick={handleAddLearningCategory} disabled={!newCatName.trim() || savingCat} className="w-6 h-6 rounded-full bg-gray-900 text-white flex items-center justify-center disabled:opacity-30" aria-label="Tambah">
                  {savingCat ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} strokeWidth={3} />}
                </button>
              </span>
            </div>
          </div>
        )}

        {loading ? (
          <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-40 rounded-2xl img-skeleton" />)}</div>
        ) : courses.length === 0 && series.length === 0 ? (
          <div className="rounded-2xl bg-white border border-gray-100 py-16 text-center">
            <GraduationCap size={26} className="mx-auto text-gray-300 mb-3" />
            <p className="text-sm font-medium text-gray-900">Belum ada kursus</p>
            <p className="text-sm text-gray-500 mt-1 mb-4">Mula dengan cipta satu siri, kemudian tambah video kursus ke dalamnya.</p>
            <button onClick={() => { resetSeriesForm(); setShowSeriesForm(true); }} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium">
              <FolderPlus size={16} /> Cipta siri pertama
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {seriesGroups.map(({ sr, list }) => {
              const open = expandedSeries.has(sr.id) || isFiltering;
              const all = courses.filter((c) => c.series_id === sr.id);
              const doneTotal = all.reduce((sum, c) => sum + (completions[c.id] || 0), 0);
              const totalMin = all.reduce((sum, c) => sum + (c.duration_minutes || 0), 0);
              return (
                <section key={sr.id} className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
                  <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5">
                    <button onClick={() => toggleSeries(sr.id)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                      <span className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                        <Layers size={17} strokeWidth={1.75} className="text-gray-700" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="text-[15px] font-semibold text-gray-900 truncate">{sr.title}</span>
                          <span className={`inline-flex h-5 px-1.5 items-center rounded-md text-[11px] font-medium shrink-0 ${sr.is_published ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                            {sr.is_published ? 'Diterbitkan' : 'Draf'}
                          </span>
                        </span>
                        <span className="block text-xs text-gray-400 truncate mt-0.5">
                          {all.length} kursus{totalMin ? ` · ${totalMin} min` : ''} · {doneTotal.toLocaleString('en-US')} selesai{sr.description ? ` · ${sr.description}` : ''}
                        </span>
                      </span>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button onClick={() => togglePublish(sr)} className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs text-gray-600 hover:bg-gray-100 hover:text-gray-900" title={sr.is_published ? 'Jadikan draf' : 'Terbitkan'}>
                        {sr.is_published ? <EyeOff size={14} /> : <Eye size={14} />} {sr.is_published ? 'Draf' : 'Terbit'}
                      </button>
                      <button onClick={() => handleEditSeries(sr)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" title="Edit siri"><Edit2 size={15} /></button>
                      <button onClick={() => setDeleteConfirm({ type: 'series', id: sr.id, title: sr.title })} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-red-50 hover:text-red-600" title="Padam siri"><Trash2 size={15} /></button>
                      <button onClick={() => toggleSeries(sr.id)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" aria-label="Buka/tutup">
                        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>
                  {open && (
                    <div className="border-t border-gray-100">
                      {list.length === 0 ? (
                        <p className="px-5 py-6 text-center text-sm text-gray-400">Tiada kursus dalam siri ini lagi.</p>
                      ) : (
                        <ul className="divide-y divide-gray-100">{list.map((c) => <CourseRow key={c.id} course={c} />)}</ul>
                      )}
                      <button onClick={() => openNewCourse(sr.id)} className="w-full flex items-center justify-center gap-1.5 h-11 border-t border-gray-100 text-[13px] text-gray-500 hover:bg-gray-50 hover:text-gray-900">
                        <Plus size={14} /> Tambah kursus ke siri ini
                      </button>
                    </div>
                  )}
                </section>
              );
            })}

            {coursesWithoutSeries.length > 0 && (
              <section className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100">
                  <p className="text-[15px] font-semibold text-gray-900">Kursus tanpa siri</p>
                  <p className="text-xs text-gray-400 mt-0.5">Edit kursus untuk masukkan ke dalam siri.</p>
                </div>
                <ul className="divide-y divide-gray-100">{coursesWithoutSeries.map((c) => <CourseRow key={c.id} course={c} />)}</ul>
              </section>
            )}

            {isFiltering && filteredCourses.length === 0 && (
              <div className="rounded-2xl bg-white border border-gray-100 py-12 text-center text-sm text-gray-500">
                Tiada kursus sepadan.{' '}
                <button onClick={() => { setQuery(''); setLevelFilter('all'); }} className="font-medium text-gray-900 hover:underline underline-offset-4">Kosongkan penapis</button>
              </div>
            )}
          </div>
        )}

        {/* Course editor */}
        {showCourseForm && (() => {
          const url = courseForm.video_url.trim();
          const vType = url ? getVideoType(url) : 'unknown';
          const autoThumb =
            vType === 'youtube' && extractYouTubeVideoId(url) ? getYouTubeThumbnailUrl(extractYouTubeVideoId(url)!, 'hq')
            : vType === 'vimeo' && extractVimeoVideoId(url) ? getVimeoThumbnailUrl(extractVimeoVideoId(url)!)
            : '';
          const thumb = uploadedThumbnailUrl || autoThumb;
          const isUploadedFile = !!uploadedVideoUrl && uploadedVideoUrl === courseForm.video_url && vType === 'unknown' && !/youtu|vimeo/i.test(url);
          const urlInvalid = !!url && vType === 'unknown' && !isUploadedFile;
          const currentLevel = LEVELS.find((l) => l.v.toLowerCase() === (courseForm.difficulty_level || '').toLowerCase())?.v;
          return (
          <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-6">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={resetCourseForm} />
            <div className="relative w-full sm:max-w-2xl lg:max-w-5xl max-h-[100dvh] sm:max-h-[92vh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden">
              <div className="flex items-center gap-3 px-5 sm:px-6 h-16 border-b border-gray-100 shrink-0">
                <div className="flex-1 min-w-0">
                  <h2 className="text-[17px] font-semibold text-gray-900">{editingCourse ? 'Edit kursus' : 'Kursus baru'}</h2>
                  <p className="text-xs text-gray-500 truncate">{editingCourse ? editingCourse.title : 'Tampal pautan video, isi tajuk, simpan.'}</p>
                </div>
                <button onClick={resetCourseForm} className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" aria-label="Tutup"><X size={18} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 sm:p-6">
               <div className="grid lg:grid-cols-[1.15fr,1fr] gap-5 lg:gap-7">
                {/* Video with live preview */}
                <div>
                  <div className="flex items-center justify-between gap-3 mb-1.5">
                    <label className="block text-[13px] font-medium text-gray-700" htmlFor="lc-video">Video kursus</label>
                    {previewPlaying && <button type="button" onClick={() => setPreviewPlaying(false)} className="text-[11px] font-medium text-gray-500 hover:text-gray-900">Berhenti pratonton</button>}
                    <span className="text-[11px] text-gray-400">Pautan YouTube/Vimeo atau fail</span>
                  </div>
                  <div className="rounded-2xl border border-gray-200 overflow-hidden focus-within:border-gray-400 focus-within:ring-4 focus-within:ring-gray-100 transition-shadow">
                    <div className="relative aspect-video sm:aspect-[2/1] lg:aspect-video bg-gray-100">
                      {previewPlaying && vType === 'youtube' && extractYouTubeVideoId(url) ? (
                        <iframe
                          src={getYouTubeEmbedUrl(extractYouTubeVideoId(url)!, true, window.location.origin)}
                          title="Pratonton video"
                          className="absolute inset-0 w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      ) : previewPlaying && vType === 'vimeo' && extractVimeoVideoId(url) ? (
                        <iframe
                          src={getVimeoEmbedUrl(extractVimeoVideoId(url)!, true)}
                          title="Pratonton video"
                          className="absolute inset-0 w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      ) : thumb ? (
                        <img src={thumb} alt="" className="absolute inset-0 w-full h-full object-cover" />
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-gray-400">
                          {uploadingVideo ? <Loader2 size={22} className="animate-spin" /> : <PlayCircle size={28} strokeWidth={1.5} />}
                          <span className="text-xs">{uploadingVideo ? 'Memuat naik video...' : 'Pratonton muncul bila pautan ditampal'}</span>
                        </div>
                      )}
                      {thumb && !previewPlaying && (
                        <button
                          type="button"
                          onClick={() => setPreviewPlaying(true)}
                          className="absolute inset-0 flex items-center justify-center group"
                          aria-label="Main video"
                        >
                          <span className="w-12 h-12 rounded-full bg-black/55 backdrop-blur flex items-center justify-center group-hover:bg-black/70 group-hover:scale-105 transition"><PlayCircle size={24} className="text-white" /></span>
                        </button>
                      )}
                      <label className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-black/55 backdrop-blur text-xs font-medium text-white hover:bg-black/70 cursor-pointer">
                        {uploadingThumbnail ? <Loader2 size={13} className="animate-spin" /> : <ImageIcon size={13} />} {uploadedThumbnailUrl ? 'Tukar gambar' : 'Gambar sendiri'}
                        <input type="file" accept="image/*" className="hidden" onChange={handleThumbnailUpload} />
                      </label>
                    </div>
                    <div className="flex items-center gap-2 p-1.5 border-t border-gray-100 bg-white">
                      <input
                        id="lc-video"
                        value={courseForm.video_url}
                        onChange={(e) => {
                          setCourseForm({ ...courseForm, video_url: e.target.value });
                          setUploadedVideoUrl('');
                          setPreviewPlaying(false);
                          if (uploadedThumbnailUrl && /ytimg|vumbnail|youtube/.test(uploadedThumbnailUrl)) setUploadedThumbnailUrl('');
                        }}
                        aria-label="Pautan video YouTube atau Vimeo"
                        placeholder="Tampal pautan YouTube atau Vimeo di sini"
                        className="flex-1 min-w-0 h-10 px-2.5 text-sm bg-transparent outline-none text-gray-900 placeholder-gray-400"
                      />
                      <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-gray-100 text-xs font-medium text-gray-700 hover:bg-gray-200 cursor-pointer shrink-0">
                        <Upload size={13} /> Muat naik fail
                        <input type="file" accept="video/*" className="hidden" onChange={handleVideoUpload} disabled={uploadingVideo} />
                      </label>
                    </div>
                  </div>
                  <p className={`text-[11px] mt-1.5 ${urlInvalid ? 'text-red-600' : 'text-gray-400'}`}>
                    {urlInvalid
                      ? 'Pautan tidak dikenali. Guna pautan YouTube (youtube.com / youtu.be) atau Vimeo.'
                      : vType === 'youtube' ? 'Video YouTube dikesan.' : vType === 'vimeo' ? 'Video Vimeo dikesan.' : isUploadedFile ? 'Fail video dimuat naik.' : 'Fail video maks 500MB.'}
                  </p>
                </div>

                <div className="space-y-4">
                <div>
                  <label className={labelCls} htmlFor="lc-title">Tajuk</label>
                  <input id="lc-title" value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} placeholder="cth. Asas menulis prompt gambar produk" className={fieldClass} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="lc-desc">Penerangan</label>
                  <textarea id="lc-desc" rows={2} value={courseForm.description} onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })} placeholder="Apa yang pelajar akan belajar" className={`${fieldClass} h-auto py-2.5 resize-none`} />
                </div>

                <div className="grid grid-cols-[1fr,96px] sm:grid-cols-[1fr,auto,110px] lg:grid-cols-[1fr,96px] gap-3 items-end">
                  <div>
                    <label className={labelCls} htmlFor="lc-series">Siri</label>
                    <select id="lc-series" value={courseForm.series_id} onChange={(e) => setCourseForm({ ...courseForm, series_id: e.target.value })} className={fieldClass}>
                      <option value="">Tanpa siri</option>
                      {series.map((sr) => <option key={sr.id} value={sr.id}>{sr.title}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2 sm:col-span-1 lg:col-span-2 order-3 sm:order-none lg:order-3">
                    <p className={labelCls}>Tahap</p>
                    <div className="flex sm:inline-flex lg:flex w-full sm:w-auto lg:w-full p-1 rounded-xl bg-gray-100 h-11">
                      {LEVELS.map((l) => (
                        <button
                          key={l.v}
                          type="button"
                          onClick={() => setCourseForm({ ...courseForm, difficulty_level: l.v })}
                          className={`flex-1 sm:flex-none lg:flex-1 px-2.5 sm:px-3 rounded-lg text-[13px] transition-colors ${currentLevel === l.v ? 'bg-white text-gray-900 font-medium shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="lc-dur">Minit</label>
                    <input id="lc-dur" type="number" min={0} value={courseForm.duration_minutes} onChange={(e) => setCourseForm({ ...courseForm, duration_minutes: e.target.value })} placeholder="12" className={fieldClass} />
                  </div>
                </div>

                <details className="group rounded-xl border border-gray-100">
                  <summary className="flex items-center gap-1.5 px-3.5 h-11 cursor-pointer list-none text-[13px] font-medium text-gray-700">
                    <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
                    Pilihan lanjut <span className="font-normal text-gray-400">· kategori, nota</span>
                  </summary>
                  <div className="px-3.5 pb-4 space-y-4">
                    <div>
                      <p className={labelCls}>Kategori</p>
                      <div className="flex flex-wrap gap-1.5">
                        {categories.map((c) => (
                          <button key={c} type="button" onClick={() => setCourseForm({ ...courseForm, category: c })} className={chip(courseForm.category === c)}>{c}</button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCourseForm({ ...courseForm, is_published: !courseForm.is_published })}
                      className="w-full flex items-center justify-between rounded-xl border border-gray-200 px-3.5 py-3 text-left"
                    >
                      <span>
                        <span className="block text-sm font-medium text-gray-900">Terbitkan kursus</span>
                        <span className="block text-xs text-gray-500">{courseForm.is_published ? 'Pelajar boleh lihat kursus ini' : 'Disimpan sebagai draf sehingga anda terbitkan'}</span>
                      </span>
                      <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${courseForm.is_published ? 'bg-emerald-500' : 'bg-gray-200'}`}>
                        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${courseForm.is_published ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                      </span>
                    </button>
                    <div>
                      <label className={labelCls} htmlFor="lc-content">Nota kursus</label>
                      <textarea id="lc-content" rows={4} value={courseForm.content} onChange={(e) => setCourseForm({ ...courseForm, content: e.target.value })} placeholder="Langkah, contoh prompt atau pautan rujukan" className={`${fieldClass} h-auto py-3 resize-y`} />
                    </div>
                  </div>
                </details>
                </div>
               </div>
              </div>

              <div className="shrink-0 border-t border-gray-100 px-5 sm:px-6 py-3 flex items-center gap-2 pb-[max(12px,env(safe-area-inset-bottom))]">
                {editingCourse && (
                  <button
                    onClick={() => { const c = editingCourse; resetCourseForm(); setDeleteConfirm({ type: 'course', id: c.id, title: c.title }); }}
                    className="inline-flex items-center gap-1.5 h-11 px-3 rounded-xl text-sm text-gray-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 size={15} /> <span className="hidden sm:inline">Padam</span>
                  </button>
                )}
                <span className="flex-1" />
                <button onClick={resetCourseForm} className="h-11 px-4 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">Batal</button>
                <button
                  onClick={handleSaveCourse}
                  disabled={savingCourse || uploadingVideo || uploadingThumbnail || urlInvalid || !courseForm.title.trim() || !courseForm.description.trim()}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40"
                >
                  {savingCourse && <Loader2 size={15} className="animate-spin" />}
                  {editingCourse ? 'Simpan' : 'Tambah kursus'}
                </button>
              </div>
            </div>
          </div>
          );
        })()}

        {/* Series editor */}
        {showSeriesForm && (
          <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-6">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={resetSeriesForm} />
            <div className="relative w-full sm:max-w-md bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 h-14 border-b border-gray-100">
                <h2 className="text-[16px] font-semibold text-gray-900">{editingSeries ? 'Edit siri' : 'Siri baru'}</h2>
                <button onClick={resetSeriesForm} className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" aria-label="Tutup"><X size={18} /></button>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className={labelCls} htmlFor="sr-title">Nama siri</label>
                  <input id="sr-title" value={seriesForm.title} onChange={(e) => setSeriesForm({ ...seriesForm, title: e.target.value })} placeholder="cth. Asas Prompt AI" className={`${fieldClass} ${seriesFormErrors.title ? '!border-red-300' : ''}`} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="sr-desc">Penerangan</label>
                  <textarea id="sr-desc" rows={2} value={seriesForm.description} onChange={(e) => setSeriesForm({ ...seriesForm, description: e.target.value })} placeholder="Untuk siapa siri ini" className={`${fieldClass} h-auto py-2.5 resize-none ${seriesFormErrors.description ? '!border-red-300' : ''}`} />
                </div>
                <div>
                  <p className={labelCls}>Kategori</p>
                  <div className="flex flex-wrap gap-1.5">
                    {categories.map((c) => (
                      <button key={c} type="button" onClick={() => setSeriesForm({ ...seriesForm, category: c })} className={chip(seriesForm.category === c)}>{c}</button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSeriesForm({ ...seriesForm, is_published: !seriesForm.is_published })}
                  className="w-full flex items-center justify-between rounded-xl border border-gray-200 px-3.5 py-3 text-left"
                >
                  <span>
                    <span className="block text-sm font-medium text-gray-900">Terbitkan</span>
                    <span className="block text-xs text-gray-500">{seriesForm.is_published ? 'Pelajar boleh lihat siri ini' : 'Disimpan sebagai draf'}</span>
                  </span>
                  <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${seriesForm.is_published ? 'bg-emerald-500' : 'bg-gray-200'}`}>
                    <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${seriesForm.is_published ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                  </span>
                </button>
              </div>
              <div className="flex gap-2 px-5 pb-5 pb-[max(20px,env(safe-area-inset-bottom))]">
                <button onClick={resetSeriesForm} className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">Batal</button>
                <button onClick={handleSaveSeries} className="flex-[2] h-11 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">{editingSeries ? 'Simpan' : 'Cipta siri'}</button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={deleteConfirm !== null}
          title={deleteConfirm?.type === 'series' ? 'Padam siri?' : 'Padam kursus?'}
          message={
            deleteConfirm?.type === 'series'
              ? `Padam "${deleteConfirm?.title}"? Kursus di dalamnya tidak dipadam, ia akan jadi kursus tanpa siri.`
              : `Padam "${deleteConfirm?.title}"? Tindakan ini tidak boleh dibatalkan.`
          }
          confirmText="Padam"
          cancelText="Batal"
          type="danger"
          onConfirm={deleteConfirm?.type === 'series' ? handleDeleteSeries : handleDeleteCourse}
          onCancel={() => setDeleteConfirm(null)}
        />

        <SuccessNotification
          message={successMessage}
          isVisible={showSuccess}
          onClose={() => setShowSuccess(false)}
        />

        <AlertModal
          isOpen={!!alert}
          title={alert?.title}
          message={alert?.message || ''}
          onClose={() => setAlert(null)}
        />

        <ContentLockConfirmModal
          isOpen={!!lockingContent}
          contentTitle={lockingContent?.title || ''}
          currentlyLocked={lockingContent?.is_locked || false}
          onConfirm={(_reason, tier) => saveLock(true, tier)}
          onUnlock={() => saveLock(false)}
          onCancel={() => setLockingContent(null)}
          loading={lockLoading}
          showTierPicker
          currentTier={lockingContent?.required_tier || (lockingContent?.is_locked ? 'basic' : null)}
        />
      </div>
    </AdminLayout>
  );
}
