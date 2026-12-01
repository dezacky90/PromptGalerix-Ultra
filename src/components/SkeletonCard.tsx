import loginImage from '../assets/login-image.png';
import billboardImage from '../assets/auth/billboard.webp';
import biskutImage from '../assets/auth/biskut.webp';
import jusImage from '../assets/auth/jus.webp';
import purifierImage from '../assets/auth/purifier.webp';
import rotiImage from '../assets/auth/roti.webp';

const previewImages = [loginImage, billboardImage, biskutImage, jusImage, purifierImage, rotiImage];

export function SkeletonCard({ height = 'h-64', imageUrl = previewImages[0] }: { height?: string; imageUrl?: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <div className={`relative w-full ${height} overflow-hidden bg-gray-900`}>
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover loading-preview-image"
        />
        <div className="absolute inset-0 bg-black/20" />
        <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-2.5 py-1 text-[10px] font-medium text-white/90 backdrop-blur-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />
          Memuat...
        </div>
        <div className="absolute left-4 right-4 bottom-4 h-1 overflow-hidden rounded-full bg-white/30">
          <div className="loading-progress-bar h-full w-2/5 rounded-full bg-gradient-to-r from-cyan-300 to-white" />
        </div>
      </div>
    </div>
  );
}

export function SkeletonGrid({ count = 12 }: { count?: number }) {
  const heights = ['h-48', 'h-64', 'h-72', 'h-80', 'h-56', 'h-60'];

  return (
    <div className="masonry-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="masonry-item">
          <SkeletonCard height={heights[i % heights.length]} imageUrl={previewImages[i % previewImages.length]} />
        </div>
      ))}
    </div>
  );
}
