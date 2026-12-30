import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Home-screen icon: the favicon mark at 180px (iOS doesn't use SVG icons).
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0E0E0D" }}>
        <svg width="180" height="180" viewBox="0 0 32 32">
          <path d="M6 23 13 15.5l4.5 3.5L25 9.5" fill="none" stroke="#F2F0EA" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="25" cy="9.5" r="3" fill="#4C8DFF" />
        </svg>
      </div>
    ),
    size,
  );
}
