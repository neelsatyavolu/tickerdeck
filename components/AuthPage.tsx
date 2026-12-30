import { Mark } from "./Icon";
import { Footer } from "./Footer";

/** The frame around sign-in and the password pages: the form, and what is behind it. */
export function AuthPage({ title, lede, children }: { title: string; lede: string; children: React.ReactNode }) {
  return (
    <>
      <main className="auth">
        <div>
          <div className="brand"><Mark />tickerquill</div>
          <h1 className="title">{title}</h1>
          <p className="lede">{lede}</p>
          {children}
        </div>
        <Sample />
      </main>
      <Footer />
    </>
  );
}

const ROWS = [
  { symbol: "NVDA", width: 100 },
  { symbol: "AAPL", width: 72 },
  { symbol: "VTI", width: 58 },
  { symbol: "COST", width: 31 },
];

/** A forecast fan drawn as in the app, without figures: these are not anyone's prices. */
function Sample() {
  return (
    <div className="card auth-sample" aria-hidden="true">
      <div className="card-title">Where it has been, and where it could go</div>
      <svg viewBox="0 0 560 260" style={{ display: "block", width: "100%", marginTop: 20 }} fill="none">
        {[30, 90, 150, 210].map((y) => <line key={y} x1={0} x2={560} y1={y} y2={y} stroke="var(--line)" />)}
        <path d="M340 122C400 96 480 62 560 28V204C480 184 400 158 340 122Z" fill="var(--range-90)" />
        <path d="M340 122C400 106 480 82 560 62V160C480 150 400 138 340 122Z" fill="var(--range-50)" />
        <line x1={340} x2={340} y1={20} y2={240} stroke="var(--line-strong)" />
        <path className="auth-line" pathLength={1} d="M0 214 22 206 40 212 62 190 84 196 104 178 126 186 146 168 168 176 188 150 210 160 232 142 252 152 274 128 296 138 318 116 340 122" stroke="var(--mute)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <path className="auth-line late" pathLength={1} d="M340 122C400 118 480 108 560 98" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" />
      </svg>
      <div className="mt-24">
        {ROWS.map((r) => (
          <div key={r.symbol} className="mover-row" style={{ gridTemplateColumns: "64px minmax(0, 1fr)" }}>
            <span className="name">{r.symbol}</span>
            <span className="bar" style={{ width: `${r.width}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
