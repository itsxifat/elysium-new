export default function Loading() {
  return (
    <div className="px-gutter pt-10 pb-24" aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-6 h-3 w-40" />
      <div className="skeleton mb-12 h-12 w-72 max-w-full" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-12 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3.5">
            <div className="skeleton aspect-[3/4]" />
            <div className="skeleton h-3 w-3/4" />
            <div className="skeleton h-3 w-1/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
