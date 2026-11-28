export default function UserTableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="bg-white rounded-xl border border-gray-100 p-4 animate-pulse"
        >
          <div className="flex items-center gap-4">
            <div className="w-4 h-4 bg-gray-200 rounded"></div>
            <div className="w-12 h-12 bg-gray-200 rounded-full"></div>
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              <div className="h-3 bg-gray-200 rounded w-1/3"></div>
            </div>
            <div className="hidden md:block w-24">
              <div className="h-6 bg-gray-200 rounded-full w-full"></div>
            </div>
            <div className="hidden md:block w-20">
              <div className="h-6 bg-gray-200 rounded-full w-full"></div>
            </div>
            <div className="hidden lg:block w-32">
              <div className="h-3 bg-gray-200 rounded w-full"></div>
              <div className="h-2 bg-gray-200 rounded w-2/3 mt-1"></div>
            </div>
            <div className="w-20">
              <div className="h-8 bg-gray-200 rounded w-full"></div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
