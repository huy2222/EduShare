import { HomeHeader } from './HomePage'
import PortalFooter from '../components/PortalFooter'
import FriendsPanel from '../components/FriendsPanel'
import '../styles/social.css'

export default function FriendsPage({ authenticated = false, currentUser, onLogout = () => {} }) {
  return (
    <div className="social-page">
      <HomeHeader
        activePage="feed"
        authenticated={authenticated}
        currentUser={currentUser}
        onLogout={onLogout}
      />
      <main id="main-content" className="social-container">
        <FriendsPanel authenticated={authenticated} currentUser={currentUser} />
      </main>
      <PortalFooter authenticated={authenticated} />
    </div>
  )
}
