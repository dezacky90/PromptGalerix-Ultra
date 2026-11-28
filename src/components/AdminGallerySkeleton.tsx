export function AdminGallerySkeleton() {
  return (
    <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
      <div className="aspect-[4/3] img-skeleton" />
      <div className="p-3.5 space-y-2">
        <div className="h-4 w-3/4 rounded img-skeleton" />
        <div className="h-3 w-full rounded img-skeleton" />
        <div className="h-3 w-1/2 rounded img-skeleton" />
      </div>
    </div>
  );
}
