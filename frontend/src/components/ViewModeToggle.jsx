export default function ViewModeToggle({ value = 'grid', onChange, label = 'Chế độ hiển thị' }) {
  return (
    <div className="utex-view-toggle" role="group" aria-label={label}>
      <button
        type="button"
        className={`utex-view-toggle__btn${value === 'grid' ? ' utex-view-toggle__btn--active' : ''}`}
        aria-pressed={value === 'grid'}
        onClick={() => onChange('grid')}
        title="Hiển thị dạng thẻ"
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
        <span>Thẻ</span>
      </button>
      <button
        type="button"
        className={`utex-view-toggle__btn${value === 'list' ? ' utex-view-toggle__btn--active' : ''}`}
        aria-pressed={value === 'list'}
        onClick={() => onChange('list')}
        title="Hiển thị dạng danh sách"
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <circle cx="4" cy="6" r="1" fill="currentColor" />
          <circle cx="4" cy="12" r="1" fill="currentColor" />
          <circle cx="4" cy="18" r="1" fill="currentColor" />
        </svg>
        <span>Danh sách</span>
      </button>
    </div>
  )
}
