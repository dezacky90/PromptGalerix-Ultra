import { useState, useEffect } from 'react';
import { Plus, Calendar, Edit2, Trash2, X, Save, Upload, MapPin, Clock, Users, Eye } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { ConfirmModal } from '../components/ConfirmModal';
import { SuccessNotification } from '../components/SuccessNotification';
import AlertModal from '../components/AlertModal';
import { supabase } from '../lib/supabase';

interface Event {
  id: string;
  title: string;
  description: string;
  event_date: string;
  event_time: string | null;
  location: string | null;
  banner_url: string | null;
  category: string;
  status: 'draft' | 'published' | 'cancelled' | 'completed';
  max_attendees: number | null;
  is_free: boolean;
  price: number | null;
  discount_percentage: number | null;
  created_at: string;
  updated_at: string;
}

interface AttendanceCount {
  going: number;
  maybe: number;
  not_going: number;
}

export function EventManagement() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [showEventForm, setShowEventForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string; title: string } | null>(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [alert, setAlert] = useState<{ title?: string; message: string } | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'upcoming' | 'past' | 'draft'>('all');
  const [attendanceCounts, setAttendanceCounts] = useState<Record<string, AttendanceCount>>({});
  const [viewingAttendees, setViewingAttendees] = useState<string | null>(null);
  const [attendeesList, setAttendeesList] = useState<any[]>([]);

  const [eventForm, setEventForm] = useState({
    title: '',
    description: '',
    event_date: '',
    event_time: '',
    location: '',
    banner_url: '',
    category: 'workshop',
    status: 'published' as const,
    max_attendees: '',
    is_free: true,
    price: '',
    discount_percentage: '',
  });

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    if (events.length > 0) {
      loadAttendanceCounts();
    }
  }, [events]);

  async function loadEvents() {
    setLoading(true);
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('event_date', { ascending: false });

    if (error) {
      console.error('Error loading events:', error);
      setAlert({ title: 'Error', message: `Failed to load events: ${error.message}` });
    } else if (data) {
      setEvents(data);
    }
    setLoading(false);
  }

  async function loadAttendanceCounts() {
    const counts: Record<string, AttendanceCount> = {};

    for (const event of events) {
      const { data } = await supabase
        .from('event_attendances')
        .select('attendance_status')
        .eq('event_id', event.id);

      if (data) {
        counts[event.id] = {
          going: data.filter(a => a.attendance_status === 'going').length,
          maybe: data.filter(a => a.attendance_status === 'maybe').length,
          not_going: data.filter(a => a.attendance_status === 'not_going').length,
        };
      }
    }

    setAttendanceCounts(counts);
  }

  async function loadAttendees(eventId: string) {
    const { data } = await supabase
      .from('event_attendances')
      .select(`
        attendance_status,
        created_at,
        user_profiles!inner(
          full_name,
          email
        )
      `)
      .eq('event_id', eventId)
      .eq('attendance_status', 'going')
      .order('created_at', { ascending: false });

    if (data) {
      setAttendeesList(data);
    }
    setViewingAttendees(eventId);
  }

  async function handleSaveEvent() {
    if (!eventForm.title || !eventForm.description || !eventForm.event_date) {
      setAlert({ title: 'Required Fields', message: 'Please fill in Title, Description, and Event Date' });
      return;
    }

    const eventData = {
      title: eventForm.title.trim(),
      description: eventForm.description.trim(),
      event_date: eventForm.event_date,
      event_time: eventForm.event_time || null,
      location: eventForm.location.trim() || null,
      banner_url: eventForm.banner_url || null,
      category: eventForm.category,
      status: eventForm.status,
      max_attendees: eventForm.max_attendees ? parseInt(eventForm.max_attendees) : null,
      is_free: eventForm.is_free,
      price: eventForm.is_free ? 0 : (eventForm.price ? parseFloat(eventForm.price) : 0),
      discount_percentage: eventForm.is_free ? 0 : (eventForm.discount_percentage ? parseInt(eventForm.discount_percentage) : 0),
    };

    if (editingEvent) {
      const { data, error } = await supabase
        .from('events')
        .update(eventData)
        .eq('id', editingEvent.id)
        .select()
        .single();

      if (error) {
        console.error('Error updating event:', error);
        setAlert({ title: 'Update Failed', message: `Failed to update event: ${error.message}` });
        return;
      }

      // Update local state immediately
      if (data) {
        setEvents((prev) =>
          prev.map((e) => (e.id === editingEvent.id ? data : e))
        );
      }
    } else {
      const { data, error } = await supabase
        .from('events')
        .insert(eventData)
        .select()
        .single();

      if (error) {
        console.error('Error creating event:', error);
        setAlert({ title: 'Creation Failed', message: `Failed to create event: ${error.message}` });
        return;
      }

      // Add to local state immediately
      if (data) {
        setEvents((prev) => [data, ...prev]);
      }
    }

    resetEventForm();
    setSuccessMessage(editingEvent ? 'Event updated successfully!' : 'Event created successfully!');
    setShowSuccess(true);
  }

  async function handleDeleteEvent() {
    if (!deleteConfirm) return;

    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', deleteConfirm.id);

    if (error) {
      console.error('Error deleting event:', error);
      setAlert({ title: 'Deletion Failed', message: `Failed to delete event: ${error.message}` });
      setDeleteConfirm(null);
      return;
    }

    await loadEvents();
    setDeleteConfirm(null);
    setSuccessMessage('Event deleted successfully!');
    setShowSuccess(true);
  }

  async function handleBannerUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setAlert({ title: 'File Too Large', message: 'Banner image must be less than 5MB' });
      return;
    }

    setUploadingBanner(true);
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('event-banners')
      .upload(fileName, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError) {
      setAlert({ title: 'Upload Failed', message: `Failed to upload banner: ${uploadError.message}` });
      setUploadingBanner(false);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from('event-banners')
      .getPublicUrl(fileName);

    setEventForm({ ...eventForm, banner_url: publicUrl });
    setUploadingBanner(false);
    setSuccessMessage('Banner uploaded successfully!');
    setShowSuccess(true);
  }

  function resetEventForm() {
    setEventForm({
      title: '',
      description: '',
      event_date: '',
      event_time: '',
      location: '',
      banner_url: '',
      category: 'workshop',
      status: 'published',
      max_attendees: '',
      is_free: true,
      price: '',
      discount_percentage: '',
    });
    setEditingEvent(null);
    setShowEventForm(false);
  }

  function handleEditEvent(event: Event) {
    setEventForm({
      title: event.title,
      description: event.description,
      event_date: event.event_date,
      event_time: event.event_time || '',
      location: event.location || '',
      banner_url: event.banner_url || '',
      category: event.category,
      status: event.status,
      max_attendees: event.max_attendees?.toString() || '',
      is_free: event.is_free ?? true,
      price: event.price?.toString() || '',
      discount_percentage: event.discount_percentage?.toString() || '',
    });
    setEditingEvent(event);
    setShowEventForm(true);
  }

  function formatDate(dateString: string) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function isUpcoming(dateString: string) {
    const eventDate = new Date(dateString);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return eventDate >= today;
  }

  const filteredEvents = events.filter(event => {
    if (selectedFilter === 'all') return true;
    if (selectedFilter === 'draft') return event.status === 'draft';
    if (selectedFilter === 'upcoming') return isUpcoming(event.event_date) && event.status !== 'draft';
    if (selectedFilter === 'past') return !isUpcoming(event.event_date);
    return true;
  });

  const categories = [
    { value: 'workshop', label: 'Workshop' },
    { value: 'webinar', label: 'Webinar' },
    { value: 'meetup', label: 'Meetup' },
    { value: 'conference', label: 'Conference' },
    { value: 'training', label: 'Training' },
    { value: 'networking', label: 'Networking' },
    { value: 'other', label: 'Other' },
  ];

  return (
    <AdminLayout>
      <div>
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 md:mb-8 gap-4">
          <div>
            <h1 className="text-2xl md:text-4xl font-bold text-gray-900 mb-1 md:mb-2">
              Event Management
            </h1>
            <p className="text-gray-500 text-sm md:text-base font-medium">Create and manage events with attendance tracking</p>
          </div>
          <button
            onClick={() => setShowEventForm(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition shadow-lg hover:shadow-xl text-sm md:text-base font-semibold"
          >
            <Plus size={20} strokeWidth={2.5} />
            New Event
          </button>
        </div>

        <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
          {[
            { key: 'all', label: 'All Events' },
            { key: 'upcoming', label: 'Upcoming' },
            { key: 'past', label: 'Past' },
            { key: 'draft', label: 'Drafts' },
          ].map((filter) => (
            <button
              key={filter.key}
              onClick={() => setSelectedFilter(filter.key as any)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap ${
                selectedFilter === filter.key
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-gray-200 border-t-blue-600"></div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {filteredEvents.length === 0 ? (
              <div className="col-span-full text-center py-20">
                <Calendar className="mx-auto text-gray-400 mb-4" size={64} strokeWidth={1.5} />
                <h3 className="text-xl font-semibold text-gray-700 mb-2">No events found</h3>
                <p className="text-gray-400 mb-6">Start by creating your first event</p>
              </div>
            ) : (
              filteredEvents.map((event) => {
                const attendance = attendanceCounts[event.id] || { going: 0, maybe: 0, not_going: 0 };
                const totalAttending = attendance.going + attendance.maybe;

                return (
                  <div
                    key={event.id}
                    className="bg-white rounded-2xl shadow-sm hover:shadow-md transition border border-gray-100 overflow-hidden"
                  >
                    {event.banner_url && (
                      <img
                        src={event.banner_url}
                        alt={event.title}
                        className="w-full h-48 object-cover"
                      />
                    )}
                    <div className="p-6">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h3 className="text-xl font-bold text-gray-900">{event.title}</h3>
                            {event.status === 'draft' && (
                              <span className="text-xs px-2.5 py-1 bg-amber-100 text-amber-700 rounded-full font-medium">
                                Draft
                              </span>
                            )}
                            {event.status === 'cancelled' && (
                              <span className="text-xs px-2.5 py-1 bg-red-100 text-red-700 rounded-full font-medium">
                                Cancelled
                              </span>
                            )}
                          </div>
                          <span className="inline-flex items-center text-xs px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full font-semibold capitalize">
                            {event.category}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleEditEvent(event)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Edit event"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button
                            onClick={() => setDeleteConfirm({ id: event.id, title: event.title })}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Delete event"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>

                      <p className="text-gray-600 text-sm mb-4 line-clamp-2">{event.description}</p>

                      <div className="space-y-2 mb-4">
                        <div className="flex items-center gap-2 text-sm text-gray-700">
                          <Calendar size={16} className="text-blue-600" />
                          <span>{formatDate(event.event_date)}</span>
                          {isUpcoming(event.event_date) && (
                            <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded-full font-medium">
                              Upcoming
                            </span>
                          )}
                        </div>
                        {event.event_time && (
                          <div className="flex items-center gap-2 text-sm text-gray-700">
                            <Clock size={16} className="text-blue-600" />
                            <span>{event.event_time}</span>
                          </div>
                        )}
                        {event.location && (
                          <div className="flex items-center gap-2 text-sm text-gray-700">
                            <MapPin size={16} className="text-blue-600" />
                            <span className="line-clamp-1">{event.location}</span>
                          </div>
                        )}
                      </div>

                      <div className="mb-4">
                        {event.is_free ? (
                          <div className="inline-flex items-center px-3 py-1.5 bg-green-100 text-green-700 rounded-lg font-bold text-sm">
                            FREE EVENT
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {event.discount_percentage && event.discount_percentage > 0 ? (
                              <>
                                <div className="flex items-center gap-2">
                                  <span className="text-gray-500 line-through text-sm">
                                    RM {event.price?.toFixed(2)}
                                  </span>
                                  <span className="text-xs px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full font-bold">
                                    -{event.discount_percentage}%
                                  </span>
                                </div>
                                <div className="text-lg font-bold text-green-600">
                                  RM {((event.price || 0) * (1 - (event.discount_percentage || 0) / 100)).toFixed(2)}
                                </div>
                              </>
                            ) : (
                              <div className="text-lg font-bold text-gray-900">
                                RM {event.price?.toFixed(2)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                        <div className="flex items-center gap-4 text-sm">
                          <div className="flex items-center gap-1">
                            <Users size={16} className="text-green-600" />
                            <span className="font-semibold text-green-700">{attendance.going}</span>
                            <span className="text-gray-500">Going</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="font-semibold text-amber-700">{attendance.maybe}</span>
                            <span className="text-gray-500">Maybe</span>
                          </div>
                        </div>
                        <button
                          onClick={() => loadAttendees(event.id)}
                          className="flex items-center gap-1 px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Eye size={16} />
                          View Attendees
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {showEventForm && (
          <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
            <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
              <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl my-8">
              <div className="bg-gradient-to-r from-blue-600 to-cyan-600 text-white p-6 flex items-center justify-between rounded-t-2xl">
                <div>
                  <h2 className="text-2xl font-bold">
                    {editingEvent ? 'Edit Event' : 'Create New Event'}
                  </h2>
                  <p className="text-blue-100 text-sm mt-1">Fill in the details below</p>
                </div>
                <button
                  onClick={resetEventForm}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="p-6 space-y-6">
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <Calendar className="text-blue-600 mt-0.5" size={20} />
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900 mb-1">Event Title <span className="text-red-500">*</span></h3>
                      <input
                        type="text"
                        value={eventForm.title}
                        onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-lg font-medium"
                        placeholder="e.g., AI Mastery Workshop 2025"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                  <label className="block text-sm font-semibold text-gray-900 mb-3">
                    Event Banner Image
                  </label>
                  <div className="space-y-3">
                    {eventForm.banner_url && (
                      <div className="relative group">
                        <img
                          src={eventForm.banner_url}
                          alt="Banner preview"
                          className="w-full h-48 object-cover rounded-lg border-2 border-gray-300"
                        />
                        <button
                          onClick={() => setEventForm({ ...eventForm, banner_url: '' })}
                          className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    )}
                    <label className="flex items-center justify-center gap-2 px-4 py-4 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-500 transition-colors cursor-pointer bg-white hover:bg-blue-50">
                      <Upload size={20} className="text-gray-500" />
                      <span className="text-sm font-medium text-gray-700">
                        {uploadingBanner ? 'Uploading...' : eventForm.banner_url ? 'Change Banner' : 'Click to Upload Banner'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleBannerUpload}
                        disabled={uploadingBanner}
                        className="hidden"
                      />
                    </label>
                    <p className="text-xs text-gray-500 flex items-center gap-1">
                      <span className="inline-block w-1.5 h-1.5 bg-gray-400 rounded-full"></span>
                      JPG, PNG, WebP (max 5MB)
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">
                    Description <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={eventForm.description}
                    onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                    rows={4}
                    placeholder="Describe what attendees will learn and experience..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">
                      Event Date <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="date"
                        value={eventForm.event_date}
                        onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">Event Time</label>
                    <div className="relative">
                      <Clock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="time"
                        value={eventForm.event_time}
                        onChange={(e) => setEventForm({ ...eventForm, event_time: e.target.value })}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">Location</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input
                      type="text"
                      value={eventForm.location}
                      onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                      className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder="Physical address or online meeting link"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">Category</label>
                    <select
                      value={eventForm.category}
                      onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      {categories.map((cat) => (
                        <option key={cat.value} value={cat.value}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">Status</label>
                    <select
                      value={eventForm.status}
                      onChange={(e) => setEventForm({ ...eventForm, status: e.target.value as any })}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-900 mb-2">
                      Max Attendees
                    </label>
                    <div className="relative">
                      <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        type="number"
                        value={eventForm.max_attendees}
                        onChange={(e) => setEventForm({ ...eventForm, max_attendees: e.target.value })}
                        className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Unlimited"
                        min="1"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-200 rounded-xl p-5">
                  <h3 className="font-bold text-gray-900 mb-4 text-lg">Event Pricing</h3>

                  <div className="mb-4">
                    <label className="flex items-center gap-3 cursor-pointer group">
                      <div className="relative">
                        <input
                          type="checkbox"
                          checked={eventForm.is_free}
                          onChange={(e) => setEventForm({ ...eventForm, is_free: e.target.checked, price: '', discount_percentage: '' })}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-300 rounded-full peer-checked:bg-green-500 transition-colors"></div>
                        <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform peer-checked:translate-x-5"></div>
                      </div>
                      <span className="font-semibold text-gray-900 group-hover:text-green-600 transition-colors">
                        This event is FREE
                      </span>
                    </label>
                  </div>

                  {!eventForm.is_free && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                      <div>
                        <label className="block text-sm font-semibold text-gray-900 mb-2">
                          Price (RM) <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-semibold">RM</span>
                          <input
                            type="number"
                            value={eventForm.price}
                            onChange={(e) => setEventForm({ ...eventForm, price: e.target.value })}
                            className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                            placeholder="0.00"
                            min="0"
                            step="0.01"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-900 mb-2">
                          Discount (%)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            value={eventForm.discount_percentage}
                            onChange={(e) => setEventForm({ ...eventForm, discount_percentage: e.target.value })}
                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                            placeholder="0"
                            min="0"
                            max="100"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 font-semibold">%</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {!eventForm.is_free && eventForm.price && (
                    <div className="mt-4 p-4 bg-white rounded-lg border-2 border-green-300">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-700 font-medium">Original Price:</span>
                        <span className="text-gray-900 font-semibold">RM {parseFloat(eventForm.price).toFixed(2)}</span>
                      </div>
                      {eventForm.discount_percentage && parseInt(eventForm.discount_percentage) > 0 && (
                        <>
                          <div className="flex items-center justify-between mt-2">
                            <span className="text-gray-700 font-medium">Discount:</span>
                            <span className="text-orange-600 font-semibold">-{eventForm.discount_percentage}%</span>
                          </div>
                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-200">
                            <span className="text-gray-900 font-bold text-lg">Final Price:</span>
                            <span className="text-green-600 font-bold text-xl">
                              RM {(parseFloat(eventForm.price) * (1 - parseInt(eventForm.discount_percentage) / 100)).toFixed(2)}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {eventForm.is_free && (
                    <div className="mt-3 p-3 bg-green-100 rounded-lg border border-green-300">
                      <p className="text-green-800 font-semibold text-center">This event is FREE for all attendees</p>
                    </div>
                  )}
                </div>

                <div className="flex gap-3 pt-4 border-t border-gray-200">
                  <button
                    onClick={handleSaveEvent}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-xl hover:from-blue-700 hover:to-cyan-700 transition font-semibold shadow-lg hover:shadow-xl"
                  >
                    <Save size={20} />
                    {editingEvent ? 'Update Event' : 'Create Event'}
                  </button>
                  <button
                    onClick={resetEventForm}
                    className="px-6 py-3 border-2 border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
            </div>
          </div>
        )}

        {viewingAttendees && (
          <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
            <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
              <div className="bg-white rounded-2xl max-w-lg w-full my-8">
              <div className="sticky top-0 bg-white border-b border-gray-200 p-6 flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-900">Event Attendees</h2>
                <button
                  onClick={() => setViewingAttendees(null)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X size={24} />
                </button>
              </div>
              <div className="p-6">
                {attendeesList.length === 0 ? (
                  <p className="text-center text-gray-500 py-8">No attendees yet</p>
                ) : (
                  <div className="space-y-3">
                    {attendeesList.map((attendee, index) => (
                      <div key={index} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                        <div className="w-10 h-10 bg-gradient-to-r from-blue-500 to-cyan-500 text-white rounded-full flex items-center justify-center font-bold">
                          {attendee.user_profiles.full_name?.charAt(0) || 'U'}
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-gray-900">{attendee.user_profiles.full_name || 'User'}</p>
                          <p className="text-xs text-gray-500">{attendee.user_profiles.email}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={deleteConfirm !== null}
          title="Delete Event?"
          message={`Are you sure you want to delete "${deleteConfirm?.title}"? This will also delete all attendance records. This action cannot be undone.`}
          confirmText="Delete"
          cancelText="Cancel"
          type="danger"
          onConfirm={handleDeleteEvent}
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
      </div>
    </AdminLayout>
  );
}
