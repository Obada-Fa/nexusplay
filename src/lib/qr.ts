/**
 * A link as a QR code, for an <img>. Drawn as lines, so it is sharp in every size.
 * Dark on light: many phone cameras don't read an inverted code. Whoever shows it puts something light behind it. The colour is --np-ink of look.css.
 * `small`: for the corner of a game. Fewer squares, so each is larger, with less spare information and a thinner edge.
 */
export async function drawQr(link: string, small = false): Promise<string> {
  const { default: QRCode } = await import("qrcode");
  const drawn = await QRCode.toString(link, { type: "svg", margin: small ? 2 : 4, errorCorrectionLevel: small ? "L" : "M", color: { dark: "#12291b", light: "#0000" } });
  return `data:image/svg+xml,${encodeURIComponent(drawn)}`;
}
