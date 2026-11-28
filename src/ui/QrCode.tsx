import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Inline SVG QR code (error correction M). Scales to its container width. */
export function QrCode({ value, className = "" }: { value: string; className?: string }) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(value, { type: "svg", errorCorrectionLevel: "M", margin: 0 })
      .then((markup) => !cancelled && setSvg(markup))
      .catch(() => !cancelled && setSvg(null));
    return () => {
      cancelled = true;
    };
  }, [value]);

  // The markup comes from the qrcode library, encoding our own URL.
  return svg ? (
    <div className={`[&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <div className={className} />
  );
}
