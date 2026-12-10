export function CardGridSkeleton({ count = 3, label = 'Đang tải dữ liệu…', view = 'grid' }) {
  return (
    <div className="utex-skeleton-wrap" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className={`utex-skeleton-grid${view === 'list' ? ' utex-skeleton-grid--list' : ''}`} aria-hidden="true">
        {Array.from({ length: count }).map((_, index) => (
          <div className="utex-skeleton-card" key={index}>
            <div className="utex-skeleton-card__body">
              <div className="utex-skeleton-line utex-skeleton-line--title" />
              <div className="utex-skeleton-line utex-skeleton-line--meta" />
              <div className="utex-skeleton-line utex-skeleton-line--text" />
              <div className="utex-skeleton-card__footer">
                <div className="utex-skeleton-line utex-skeleton-line--short" />
                <div className="utex-skeleton-line utex-skeleton-line--btn" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
