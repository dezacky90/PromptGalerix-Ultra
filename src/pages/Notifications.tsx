import { memo } from 'react';
import { Bell, CheckCheck, Trash2, Sparkles, BookOpen, Info, Sparkles as BrandSparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../hooks/useNotifications';
import { useAuth } from '../contexts/AuthContext';

interface NotificationsProps {
  onNavigate?: (tab: 'learning' | 'home') => void;
}

export const Notifications = memo(function Notifications({ onNavigate }: NotificationsProps = {}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notifications, loading, markAsRead, markAllAsRead, deleteNotification } = useNotifications();

  function getTimeAgo(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
    return date.toLocaleDateString();
  }

  function getNotificationIcon(type: string) {
    switch (type) {
      case 'new_prompt':
        return <Sparkles className="text-blue-600" size={20} />;
      case 'learning_update':
        return <BookOpen className="text-cyan-600" size={20} />;
      case 'system':
        return <Info className="text-gray-700" size={20} />;
      default:
        return <Bell className="text-blue-600" size={20} />;
    }
  }

  async function handleNotificationClick(notification: any) {
    if (!notification.is_read) {
      await markAsRead(notification.id);
    }

    if (onNavigate) {
      if (notification.type === 'learning_update') {
        onNavigate('learning');
      } else if (notification.type === 'new_prompt') {
        onNavigate('home');
      }
    }
  }

  if (!user) {
    return (
      <div className="min-h-full flex items-center justify-center pb-20 bg-gradient-to-br from-blue-600 via-cyan-600 to-blue-700">
        <div className="text-center">
          <Bell className="mx-auto mb-4 text-white/80" size={48} />
          <p className="text-white mb-4">Sign in to view notifications</p>
          <button
            onClick={() => navigate('/login')}
            className="px-6 py-2 bg-white text-blue-600 font-semibold rounded-lg hover:bg-white/90 transition shadow-lg"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full pb-20 bg-gradient-to-br from-blue-600 via-cyan-600 to-blue-700">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8">
        <div className="flex items-center justify-center gap-2 mb-4">
          <BrandSparkles className="text-white" size={20} />
          <h2 className="text-xl font-bold text-white">
            PromptGalerix
          </h2>
        </div>
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="relative">
              <Bell className="text-white" size={28} />
              {notifications.filter((n) => !n.is_read).length > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
                  {notifications.filter((n) => !n.is_read).length > 9 ? '9+' : notifications.filter((n) => !n.is_read).length}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold text-white">
              Notifications
            </h1>
          </div>
          {notifications.length > 0 && notifications.some((n) => !n.is_read) && (
            <button
              onClick={() => markAllAsRead()}
              className="text-sm text-white/90 hover:text-white font-medium flex items-center gap-1 bg-white/10 px-3 py-1.5 rounded-lg hover:bg-white/20 transition backdrop-blur-sm"
            >
              <CheckCheck size={16} />
              Mark all read
            </button>
          )}
        </div>

        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-white/30 border-t-white"></div>
          </div>
        ) : notifications.length === 0 ? (
          <div className="text-center py-12">
            <Bell className="mx-auto mb-4 text-white/50" size={48} />
            <p className="text-white">No notifications yet</p>
            <p className="text-sm text-white/70 mt-2">
              You'll be notified when admins add new prompts or learning content
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notification) => (
              <div
                key={notification.id}
                className={`bg-white/10 backdrop-blur-sm rounded-2xl p-5 border transition cursor-pointer hover:bg-white/20 ${
                  notification.is_read
                    ? 'border-white/20'
                    : 'border-white/30 bg-white/15'
                }`}
                onClick={() => handleNotificationClick(notification)}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${
                    notification.is_read ? 'bg-white/50' : 'bg-white'
                  }`} />
                  <div className="flex-shrink-0 mt-0.5 bg-white rounded-lg p-1.5">
                    {getNotificationIcon(notification.type)}
                  </div>
                  <div className="flex-grow min-w-0">
                    <h3 className="font-semibold text-white mb-1">
                      {notification.title}
                    </h3>
                    <p className="text-sm text-white/80 mb-2">
                      {notification.message}
                    </p>
                    <span className="text-xs text-white/60">
                      {getTimeAgo(notification.created_at)}
                    </span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNotification(notification.id);
                    }}
                    className="flex-shrink-0 text-white/60 hover:text-red-300 transition-colors"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
