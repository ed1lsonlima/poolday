// Selo verde de "incluído", igual no cadastro e na página do espaço.
export default function GreenCheck({ size = 18 }) {
  return <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
    <circle cx="10" cy="10" r="10" className="fill-emerald-500"/>
    <path d="M5.6 10.4l3 3 5.8-6.4" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}
