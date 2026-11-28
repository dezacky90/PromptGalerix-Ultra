export function SkeletonCard({ height = 'h-64' }: { height?: string }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <div
        className={`w-full ${height} image-loading`}
      />
    </div>
  );
}

export function SkeletonGrid({ count = 12 }: { count?: number }) {
  const heights = ['h-48', 'h-64', 'h-72', 'h-80', 'h-56', 'h-60'];

  return (
    <div className="masonry-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="masonry-item">
          <SkeletonCard height={heights[i % heights.length]} />
        </div>
      ))}
    </div>
  );
}
