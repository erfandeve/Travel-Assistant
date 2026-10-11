import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2463d6"/><stop offset="1" stop-color="#1fb5a3"/></linearGradient></defs><path d="M16 1.8C9.2 1.8 4.2 6.8 4.2 13.3c0 7.7 9.6 15.6 10.9 16.6a1.5 1.5 0 0 0 1.8 0c1.3-1 10.9-8.9 10.9-16.6C27.8 6.8 22.8 1.8 16 1.8Z" fill="url(#g)"/><circle cx="16" cy="13.2" r="7.1" fill="#fff"/><path d="M16 7.9l1.45 3.35 3.35 1.45-3.35 1.45L16 17.5l-1.45-3.35-3.35-1.45 3.35-1.45Z" fill="#14305e"/></svg>`;

/** iOS home-screen icon: the Fyndo mark on white. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#ffffff",
      }}
    >
      { }
      <img
        src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`}
        width={132}
        height={132}
        alt=""
      />
    </div>,
    size,
  );
}
