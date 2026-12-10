export default function CardCover({ variant = 'DEFAULT', children }) {
  return (
    <div className={`utex-card-cover utex-card-cover--${variant}`}>
      <div className="utex-card-cover__top">{children}</div>
    </div>
  )
}
