import icon from '../assets/Logo/icon-180.png'
import banner from '../assets/Logo/banner-576.webp'

export default function BrandMark({ horizontal = false }) {
  if (horizontal) {
    return <img className="brand-banner" src={banner} alt="EduShare" width="576" height="384" />
  }

  return <img className="brand-mark" src={icon} alt="" width="180" height="180" />
}
