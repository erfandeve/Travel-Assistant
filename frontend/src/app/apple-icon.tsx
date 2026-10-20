import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="6" y1="3" x2="26" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffb020"/><stop offset=".3" stop-color="#ff5a3c"/><stop offset=".55" stop-color="#e0338f"/><stop offset=".78" stop-color="#8b3dff"/><stop offset="1" stop-color="#2f7bff"/></linearGradient></defs><path fill="url(#g)" fill-rule="evenodd" d="M16 1.8C9.2 1.8 4.2 6.8 4.2 13.3c0 7.7 9.6 15.6 10.9 16.6a1.5 1.5 0 0 0 1.8 0c1.3-1 10.9-8.9 10.9-16.6C27.8 6.8 22.8 1.8 16 1.8Zm0 6.2a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6Z"/></svg>`;

/** iOS home-screen icon: the Jaajoo pin on the brand's night background. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0b0f1a",
      }}
    >
      {}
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
