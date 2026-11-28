import { useState, useEffect, useCallback } from 'react';
import {
  Calendar, MapPin, Clock, Users, CheckCircle, HelpCircle,
  X as XIcon, Sparkles, ArrowRight, Ticket, Star,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface Event {
  id: string;
  title: string;
  description: string;
  event_date: string;
  event_time: string | null;
  location: string | null;
  banner_url: string | null;
  category: string;
  status: string;
  max_attendees: number | null;
  created_at: string;
  is_free: boolean;
  price: number | null;
  discount_percentage: number | null;
}

interface AttendanceCount {
  going: number;
  maybe: number;
  not_going: number;
}

type AttendanceStatus = 'going' | 'maybe' | 'not_going' | null;

const CATEGORY_GRADIENTS: Record<string, { from: string; to: string; hex1: string; hex2: string }> = {
  workshop:    { from: 'from-blue-500',    to: 'to-cyan-500',    hex1: '#3b82f6', hex2: '#06b6d4' },
  webinar:     { from: 'from-emerald-500', to: 'to-teal-500',    hex1: '#10b981', hex2: '#14b8a6' },
  conference:  { from: 'from-sky-500',     to: 'to-blue-600',    hex1: '#0ea5e9', hex2: '#2563eb' },
  meetup:      { from: 'from-amber-500',   to: 'to-orange-600',  hex1: '#f59e0b', hex2: '#ea580c' },
  hackathon:   { from: 'from-rose-500',    to: 'to-orange-500',  hex1: '#f43f5e', hex2: '#f97316' },
  training:    { from: 'from-teal-500',    to: 'to-emerald-600', hex1: '#14b8a6', hex2: '#059669' },
  default:     { from: 'from-gray-700',    to: 'to-gray-900',    hex1: '#374151', hex2: '#111827' },
};

const STOCK_BANNERS: Record<string, string> = {
  workshop:   'https://images.pexels.com/photos/3861969/pexels-photo-3861969.jpeg?auto=compress&cs=tinysrgb&w=800',
  webinar:    'https://images.pexels.com/photos/8386440/pexels-photo-8386440.jpeg?auto=compress&cs=tinysrgb&w=800',
  conference: 'https://images.pexels.com/photos/1181403/pexels-photo-1181403.jpeg?auto=compress&cs=tinysrgb&w=800',
  meetup:     'https://images.pexels.com/photos/1181406/pexels-photo-1181406.jpeg?auto=compress&cs=tinysrgb&w=800',
  hackathon:  'https://images.pexels.com/photos/546819/pexels-photo-546819.jpeg?auto=compress&cs=tinysrgb&w=800',
  training:   'https://images.pexels.com/photos/5256816/pexels-photo-5256816.jpeg?auto=compress&cs=tinysrgb&w=800',
  default:    'https://images.pexels.com/photos/1181244/pexels-photo-1181244.jpeg?auto=compress&cs=tinysrgb&w=800',
};

type CardSize = 'large' | 'medium' | 'small';

function assignSizes(events: Event[]): (Event & { cardSize: CardSize })[] {
  return events.map((event, i) => {
    const pos = i % 6;
    let cardSize: CardSize = 'small';
    if (pos === 0) cardSize = 'large';
    else if (pos === 3) cardSize = 'medium';
    return { ...event, cardSize };
  });
}

function getCategoryStyle(category: string) {
  const key = category.toLowerCase();
  return CATEGORY_GRADIENTS[key] || CATEGORY_GRADIENTS.default;
}

function getBannerImage(event: Event): string | null {
  if (event.banner_url) return event.banner_url;
  const key = event.category.toLowerCase();
  return STOCK_BANNERS[key] || STOCK_BANNERS.default;
}

function EventCardSkeleton({ size }: { size: CardSize }) {
  return (
    <div className={`rounded-3xl overflow-hidden animate-pulse bg-gray-200 ${
      size === 'large'  ? 'col-span-2 row-span-2 min-h-[320px] sm:min-h-[380px]'
      : size === 'medium' ? 'col-span-2 row-span-1 min-h-[180px] sm:min-h-[200px]'
      : 'col-span-1 row-span-1 min-h-[200px] sm:min-h-[220px]'
    }`} />
  );
}

function EventCard({
  event,
  cardSize,
  userStatus,
  attendance,
  onOpen,
}: {
  event: Event;
  cardSize: CardSize;
  userStatus: AttendanceStatus;
  attendance: AttendanceCount;
  onOpen: () => void;
}) {
  const isLarge = cardSize === 'large';
  const isMedium = cardSize === 'medium';
  const bgImage = getBannerImage(event);
  const style = getCategoryStyle(event.category);
  const gradient = `linear-gradient(135deg, ${style.hex1}, ${style.hex2})`;
  const upcoming = isUpcomingDate(event.event_date);
  const relDate = getRelativeDateStr(event.event_date);

  function formatPrice(event: Event): string {
    if (event.is_free) return 'FREE';
    if (!event.price) return 'FREE';
    const disc = event.discount_percentage || 0;
    const final = event.price - (event.price * disc / 100);
    return `RM ${final.toFixed(0)}`;
  }

  return (
    <div
      onClick={onOpen}
      className={`group relative rounded-3xl overflow-hidden transition duration-300 hover:shadow-2xl hover:-translate-y-1.5 cursor-pointer ${
        isLarge  ? 'col-span-2 row-span-2 min-h-[320px] sm:min-h-[380px]'
        : isMedium ? 'col-span-2 row-span-1 min-h-[180px] sm:min-h-[200px]'
        : 'col-span-1 row-span-1 min-h-[200px] sm:min-h-[220px]'
      }`}
    >
      {bgImage ? (
        <>
          <img
            src={bgImage}
            alt=""
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
          />
          <div
            className="absolute inset-0 opacity-75 mix-blend-multiply"
            style={{ background: gradient }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        </>
      ) : (
        <>
          <div className="absolute inset-0" style={{ background: gradient }} />
          <div className="absolute inset-0 opacity-30">
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/20 rounded-full blur-3xl" />
            <div className="absolute -bottom-10 -left-10 w-56 h-56 bg-white/10 rounded-full blur-3xl" />
          </div>
        </>
      )}

      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 w-8 h-8 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-300 translate-y-2 group-hover:translate-y-0">
        <ArrowRight size={14} className="text-white" />
      </div>

      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 flex flex-wrap gap-1.5">
        <span className="inline-flex items-center text-[10px] px-2.5 py-1 bg-white/20 backdrop-blur-xl text-white rounded-full font-semibold capitalize border border-white/30">
          {event.category}
        </span>
        {event.is_free ? (
          <span className="inline-flex items-center text-[10px] px-2.5 py-1 bg-emerald-500 text-white rounded-full font-bold shadow-lg">
            FREE
          </span>
        ) : (
          <span className="inline-flex items-center text-[10px] px-2.5 py-1 bg-amber-500 text-white rounded-full font-bold shadow-lg">
            {formatPrice(event)}
          </span>
        )}
      </div>

      <div className={`relative flex flex-col justify-end h-full ${
        isLarge ? 'p-5 sm:p-8' : isMedium ? 'p-4 sm:p-6' : 'p-4 sm:p-5'
      }`}>
        <div className={`${isLarge ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-10 h-10 sm:w-11 sm:h-11'} rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center mb-3 border border-white/20 group-hover:scale-110 group-hover:bg-white/30 transition duration-300 shadow-lg`}>
          <Calendar size={isLarge ? 22 : 17} className="text-white" strokeWidth={2} />
        </div>

        <h3 className={`font-bold text-white mb-1 leading-tight ${
          isLarge ? 'text-xl sm:text-2xl' : 'text-sm sm:text-base'
        }`}>
          {event.title}
        </h3>

        {(isLarge || isMedium) && (
          <p className="text-white/70 text-xs sm:text-sm leading-relaxed line-clamp-2 mb-2">
            {event.description}
          </p>
        )}

        <div className={`flex items-center gap-1.5 text-white/80 text-[11px] mb-3 ${isLarge ? '' : 'hidden sm:flex'}`}>
          <Calendar size={11} />
          <span className="truncate">{formatDateShort(event.event_date)}</span>
          {event.event_time && (
            <>
              <span className="opacity-40">·</span>
              <Clock size={11} />
              <span>{event.event_time}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {relDate && upcoming && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-green-500/80 backdrop-blur-md text-white border border-green-400/30 shadow-lg">
              <Star size={11} />
              {relDate}
            </div>
          )}
          {!upcoming && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/15 backdrop-blur-md text-white border border-white/20">
              Past Event
            </div>
          )}
          {attendance.going > 0 && (
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-white/15 backdrop-blur-md text-white border border-white/20">
              <Users size={11} />
              {attendance.going}
            </div>
          )}
          {userStatus === 'going' && (
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-green-500/80 text-white">
              <CheckCircle size={11} />
              Going
            </div>
          )}
          {userStatus === 'maybe' && (
            <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-amber-500/80 text-white">
              <HelpCircle size={11} />
              Maybe
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function isUpcomingDate(dateString: string): boolean {
  const eventDate = new Date(dateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return eventDate >= today;
}

function getRelativeDateStr(dateString: string): string | null {
  const eventDate = new Date(dateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((eventDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 1 && diffDays <= 7) return `In ${diffDays} days`;
  return null;
}

function formatDateShort(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

function formatDateFull(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    weekday: 'short', year: 'numeric', month: 'long', day: 'numeric',
  });
}

export function Events() {
  const { user } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [userAttendance, setUserAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [attendanceCounts, setAttendanceCounts] = useState<Record<string, AttendanceCount>>({});
  const [showFilter, setShowFilter] = useState<'all' | 'upcoming' | 'past'>('upcoming');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('status', 'published')
      .order('event_date', { ascending: true });

    if (error) {
      console.error('Error loading events:', error);
    } else if (data) {
      setEvents(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  useEffect(() => {
    if (user && events.length > 0) loadUserAttendance();
  }, [user, events]);

  useEffect(() => {
    if (events.length > 0) loadAttendanceCounts();
  }, [events]);

  async function loadUserAttendance() {
    if (!user) return;
    const { data } = await supabase
      .from('event_attendances')
      .select('event_id, attendance_status')
      .eq('user_id', user.id);

    if (data) {
      const attendance: Record<string, AttendanceStatus> = {};
      data.forEach((r) => { attendance[r.event_id] = r.attendance_status; });
      setUserAttendance(attendance);
    }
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
          going:     data.filter((a) => a.attendance_status === 'going').length,
          maybe:     data.filter((a) => a.attendance_status === 'maybe').length,
          not_going: data.filter((a) => a.attendance_status === 'not_going').length,
        };
      }
    }
    setAttendanceCounts(counts);
  }

  async function handleAttendance(eventId: string, status: AttendanceStatus) {
    if (!user) return;
    const current = userAttendance[eventId];

    if (current === status) {
      const { error } = await supabase
        .from('event_attendances')
        .delete()
        .eq('event_id', eventId)
        .eq('user_id', user.id);
      if (!error) {
        setUserAttendance((prev) => ({ ...prev, [eventId]: null }));
        await loadAttendanceCounts();
      }
    } else if (current) {
      const { error } = await supabase
        .from('event_attendances')
        .update({ attendance_status: status })
        .eq('event_id', eventId)
        .eq('user_id', user.id);
      if (!error) {
        setUserAttendance((prev) => ({ ...prev, [eventId]: status }));
        await loadAttendanceCounts();
      }
    } else {
      const { error } = await supabase
        .from('event_attendances')
        .insert({ event_id: eventId, user_id: user.id, attendance_status: status });
      if (!error) {
        setUserAttendance((prev) => ({ ...prev, [eventId]: status }));
        await loadAttendanceCounts();
      }
    }
  }

  function calculateFinalPrice(event: Event) {
    if (event.is_free || !event.price) return 0;
    const disc = event.discount_percentage || 0;
    return event.price - (event.price * disc / 100);
  }

  function formatPrice(price: number) { return `RM ${price.toFixed(2)}`; }

  const categories = ['all', ...Array.from(new Set(events.map((e) => e.category)))];

  const filteredEvents = events.filter((event) => {
    const matchesCat = selectedCategory === 'all' || event.category === selectedCategory;
    const upcoming = isUpcomingDate(event.event_date);
    if (showFilter === 'upcoming') return matchesCat && upcoming;
    if (showFilter === 'past') return matchesCat && !upcoming;
    return matchesCat;
  });

  const sizedEvents = assignSizes(filteredEvents);

  return (
    <div className="min-h-full pb-24 bg-gray-50">
      <div className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-600 flex items-center justify-center shadow-sm">
              <Sparkles size={16} className="text-white" strokeWidth={2.5} />
            </div>
            <h1 className="text-lg font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
              PromptGalerix
            </h1>
          </div>
        </div>
      </div>

      <div className="w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-600 to-cyan-600 text-white px-4 py-1.5 rounded-full text-sm font-semibold mb-4 shadow-lg shadow-blue-600/20">
            <Calendar size={14} />
            Events
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">
            Discover & Join Events
          </h2>
          <p className="text-sm sm:text-base text-gray-500 max-w-md mx-auto">
            Connect, learn and grow with our community events
          </p>
        </div>

        <div className="flex gap-2 mb-4 overflow-x-auto pb-1 justify-center">
          {[
            { key: 'upcoming', label: 'Upcoming' },
            { key: 'all',      label: 'All Events' },
            { key: 'past',     label: 'Past' },
          ].map((f) => (
            <button
              key={f.key}
              onClick={() => setShowFilter(f.key as 'all' | 'upcoming' | 'past')}
              className={`px-4 py-2 rounded-full text-sm font-medium transition duration-200 whitespace-nowrap ${
                showFilter === f.key
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-blue-600/25'
                  : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {categories.length > 1 && (
          <div className="flex flex-wrap gap-2 mb-6 justify-center">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition duration-200 capitalize ${
                  selectedCategory === cat
                    ? 'bg-gray-900 text-white shadow-sm'
                    : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-4xl mx-auto auto-rows-auto">
            <EventCardSkeleton size="large" />
            <EventCardSkeleton size="small" />
            <EventCardSkeleton size="small" />
            <EventCardSkeleton size="medium" />
            <EventCardSkeleton size="small" />
            <EventCardSkeleton size="small" />
          </div>
        ) : sizedEvents.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 mx-auto mb-5 bg-gray-100 rounded-3xl flex items-center justify-center">
              <Calendar className="text-gray-300" size={40} />
            </div>
            <h3 className="text-lg font-semibold text-gray-700 mb-1">No events found</h3>
            <p className="text-gray-400 text-sm">Check back later for upcoming events</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-4xl mx-auto auto-rows-auto">
            {sizedEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                cardSize={event.cardSize}
                userStatus={userAttendance[event.id] ?? null}
                attendance={attendanceCounts[event.id] || { going: 0, maybe: 0, not_going: 0 }}
                onOpen={() => setSelectedEvent(event)}
              />
            ))}
          </div>
        )}

        <div className="mt-10 max-w-4xl mx-auto">
          <div className="relative bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-3xl p-6 sm:p-10 text-center overflow-hidden">
            <div className="absolute inset-0">
              <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full blur-[100px]" />
              <div className="absolute bottom-0 left-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-[80px]" />
            </div>
            <div className="relative">
              <div className="w-16 h-16 mx-auto mb-5 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-2xl flex items-center justify-center shadow-xl shadow-blue-500/30 rotate-3">
                <Ticket size={28} className="text-white" strokeWidth={2} />
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-3">
                More Events Coming Soon
              </h3>
              <p className="text-gray-400 text-sm sm:text-base max-w-lg mx-auto mb-6 leading-relaxed">
                Stay tuned for workshops, webinars and live community events.
              </p>
              <div className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 backdrop-blur-sm border border-white/10 rounded-2xl text-white font-semibold text-sm">
                <Sparkles size={16} />
                Watch This Space
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedEvent && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 overflow-y-auto animate-fade-in"
          onClick={() => setSelectedEvent(null)}
        >
          <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
            <div
              className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-3xl max-w-lg w-full shadow-2xl animate-scale-in my-8"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative h-[60vh]">
                {(() => {
                  const bgImg = getBannerImage(selectedEvent);
                  const style = getCategoryStyle(selectedEvent.category);
                  const grad = `linear-gradient(135deg, ${style.hex1}, ${style.hex2})`;
                  return (
                    <>
                      {bgImg ? (
                        <img
                          src={bgImg}
                          alt={selectedEvent.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full" style={{ background: grad }} />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/20" />
                    </>
                  );
                })()}

                <button
                  onClick={() => setSelectedEvent(null)}
                  className="absolute top-3 right-3 p-2 bg-white rounded-full transition shadow-xl hover:scale-110 z-10"
                >
                  <XIcon size={18} className="text-gray-900" />
                </button>

                <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10 flex-wrap">
                  <span className="inline-flex items-center text-[11px] px-2.5 py-1 bg-white/20 backdrop-blur-xl text-white rounded-full font-semibold capitalize border border-white/30">
                    {selectedEvent.category}
                  </span>
                  {selectedEvent.is_free ? (
                    <span className="inline-flex items-center text-[11px] px-2.5 py-1 bg-emerald-500 text-white rounded-full font-bold shadow-lg">
                      FREE EVENT
                    </span>
                  ) : (
                    <span className="inline-flex items-center text-[11px] px-2.5 py-1 bg-amber-500 text-white rounded-full font-bold shadow-lg">
                      {selectedEvent.discount_percentage && selectedEvent.discount_percentage > 0 ? (
                        <>
                          <span className="line-through opacity-70 mr-1">{formatPrice(selectedEvent.price || 0)}</span>
                          {formatPrice(calculateFinalPrice(selectedEvent))}
                        </>
                      ) : (
                        formatPrice(selectedEvent.price || 0)
                      )}
                    </span>
                  )}
                  {isUpcomingDate(selectedEvent.event_date) && getRelativeDateStr(selectedEvent.event_date) && (
                    <span className="inline-flex items-center text-[11px] px-2.5 py-1 bg-green-500 text-white rounded-full font-semibold shadow-lg">
                      {getRelativeDateStr(selectedEvent.event_date)}
                    </span>
                  )}
                  {!isUpcomingDate(selectedEvent.event_date) && (
                    <span className="inline-flex items-center text-[11px] px-2.5 py-1 bg-gray-600 text-white rounded-full font-semibold">
                      Past Event
                    </span>
                  )}
                </div>

                <div className="absolute bottom-0 left-0 right-0 p-4 space-y-3">
                  <div>
                    <h1 className="text-xl font-bold text-white mb-1.5 leading-tight drop-shadow-2xl">
                      {selectedEvent.title}
                    </h1>
                    <p className="text-white/80 text-xs leading-relaxed line-clamp-2 drop-shadow-lg">
                      {selectedEvent.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl p-2.5">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Calendar size={13} className="text-white/80" />
                        <p className="text-[9px] text-white/60 font-semibold uppercase tracking-wide">Date</p>
                      </div>
                      <p className="font-bold text-white text-xs leading-tight">{formatDateFull(selectedEvent.event_date)}</p>
                    </div>

                    {selectedEvent.event_time ? (
                      <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl p-2.5">
                        <div className="flex items-center gap-1.5 mb-1">
                          <Clock size={13} className="text-white/80" />
                          <p className="text-[9px] text-white/60 font-semibold uppercase tracking-wide">Time</p>
                        </div>
                        <p className="font-bold text-white text-xs">{selectedEvent.event_time}</p>
                      </div>
                    ) : (
                      <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl p-2.5">
                        <div className="flex items-center gap-1.5 mb-1">
                          <Users size={13} className="text-white/80" />
                          <p className="text-[9px] text-white/60 font-semibold uppercase tracking-wide">Attending</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-green-400 font-bold text-sm">{attendanceCounts[selectedEvent.id]?.going || 0}</span>
                          <span className="text-white/40 text-xs">going</span>
                        </div>
                      </div>
                    )}

                    {selectedEvent.location && (
                      <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl p-2.5 col-span-2">
                        <div className="flex items-center gap-1.5 mb-1">
                          <MapPin size={13} className="text-white/80" />
                          <p className="text-[9px] text-white/60 font-semibold uppercase tracking-wide">Location</p>
                        </div>
                        <p className="font-bold text-white text-xs truncate">{selectedEvent.location}</p>
                      </div>
                    )}

                    {selectedEvent.event_time && (
                      <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl p-2.5 col-span-2">
                        <div className="flex items-center gap-1.5 mb-1">
                          <Users size={13} className="text-white/80" />
                          <p className="text-[9px] text-white/60 font-semibold uppercase tracking-wide">Attending</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="flex items-center gap-1.5">
                            <div className="w-1.5 h-1.5 rounded-full bg-green-400" />
                            <span className="font-bold text-white text-sm">{attendanceCounts[selectedEvent.id]?.going || 0}</span>
                            <span className="text-white/50 text-xs">going</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            <span className="font-bold text-white text-sm">{attendanceCounts[selectedEvent.id]?.maybe || 0}</span>
                            <span className="text-white/50 text-xs">maybe</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 bg-gradient-to-b from-gray-900 to-gray-950 rounded-b-3xl">
                {user && isUpcomingDate(selectedEvent.event_date) && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => handleAttendance(selectedEvent.id, 'going')}
                      className={`flex flex-col items-center gap-1.5 py-3 rounded-xl font-bold transition text-[11px] ${
                        userAttendance[selectedEvent.id] === 'going'
                          ? 'bg-green-500 text-white shadow-xl shadow-green-500/50 scale-105'
                          : 'bg-white/10 text-white hover:bg-white/20 border border-white/20 backdrop-blur-xl'
                      }`}
                    >
                      <CheckCircle size={18} strokeWidth={2.5} />
                      <span>Going</span>
                    </button>
                    <button
                      onClick={() => handleAttendance(selectedEvent.id, 'maybe')}
                      className={`flex flex-col items-center gap-1.5 py-3 rounded-xl font-bold transition text-[11px] ${
                        userAttendance[selectedEvent.id] === 'maybe'
                          ? 'bg-amber-500 text-white shadow-xl shadow-amber-500/50 scale-105'
                          : 'bg-white/10 text-white hover:bg-white/20 border border-white/20 backdrop-blur-xl'
                      }`}
                    >
                      <HelpCircle size={18} strokeWidth={2.5} />
                      <span>Maybe</span>
                    </button>
                    <button
                      onClick={() => handleAttendance(selectedEvent.id, 'not_going')}
                      className={`flex flex-col items-center gap-1.5 py-3 rounded-xl font-bold transition text-[11px] ${
                        userAttendance[selectedEvent.id] === 'not_going'
                          ? 'bg-gray-600 text-white shadow-xl shadow-gray-600/50 scale-105'
                          : 'bg-white/10 text-white hover:bg-white/20 border border-white/20 backdrop-blur-xl'
                      }`}
                    >
                      <XIcon size={18} strokeWidth={2.5} />
                      <span>Can't Go</span>
                    </button>
                  </div>
                )}

                {!user && isUpcomingDate(selectedEvent.event_date) && (
                  <div className="bg-blue-500/20 backdrop-blur-xl border border-blue-400/30 rounded-xl p-3.5 text-center">
                    <p className="text-blue-200 font-semibold text-xs">Please login to mark your attendance</p>
                  </div>
                )}

                {!isUpcomingDate(selectedEvent.event_date) && (
                  <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-xl p-3.5 text-center">
                    <p className="text-white/70 font-semibold text-xs">This event has already passed</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
