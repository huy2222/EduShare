import { Link } from 'react-router-dom'

function TabIcon({ name }) {
  const paths = {
    documents: <path d="M3 7h6l2 2h10v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />,
    favorites: <path d="M6 3h12v18l-6-4-6 4Z" />,
    downloads: (
      <>
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 21h14" />
      </>
    ),
  }

  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

const LIBRARY_TABS = [
  { key: 'documents', label: 'Tài liệu của tôi', to: '/my-documents' },
  { key: 'favorites', label: 'Tài liệu yêu thích', to: '/favorites' },
  { key: 'downloads', label: 'Lịch sử tải xuống', to: '/downloads' },
]

export default function PersonalLibraryTabs({ active = 'documents' }) {
  return (
    <nav className="pl-tabs" aria-label="Thư viện cá nhân">
      {LIBRARY_TABS.map((tab) => {
        const isActive = active === tab.key
        return (
          <Link
            key={tab.key}
            to={tab.to}
            className={`pl-tabs__item${isActive ? ' is-active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
          >
            <TabIcon name={tab.key} />
            <span>{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
