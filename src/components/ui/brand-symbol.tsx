import { type CSSProperties, useId } from "react";

type BrandSymbolProps = {
    remainingCount: 0 | 1 | 2 | 3 | null;
    animated?: boolean;
};

export function BrandSymbol({ remainingCount, animated = false }: BrandSymbolProps) {
    const gradientId = useId();
    const count = remainingCount ?? 0;

    const activeFill = "var(--symbol-active-fill)";
    const inactiveFill = "#738995";

    return (
        <svg
            viewBox="0 0 80 57.2185"
            width={80}
            height={57.2185}
            className="h-auto w-[56px] shrink-0 [--symbol-active-fill:var(--symbol-light-fill)] dark:[--symbol-active-fill:var(--symbol-dark-fill)]"
            style={
                {
                    "--symbol-light-fill": `url(#${gradientId}-light)`,
                    "--symbol-dark-fill": `url(#${gradientId}-dark)`,
                } as CSSProperties
            }
            aria-hidden="true"
            focusable="false"
        >
            <defs>
                <linearGradient id={`${gradientId}-light`} x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#805920" />
                    <stop offset="35%" stopColor="#B18538" />
                    <stop offset="66%" stopColor="#E0BC69" />
                    <stop offset="100%" stopColor="#9B6C25" />
                    {animated && (
                        <animateTransform
                            attributeName="gradientTransform"
                            type="translate"
                            values="0 0;0.12 -0.12;0 0;-0.12 0.12;0 0"
                            dur="12s"
                            repeatCount="indefinite"
                        />
                    )}
                </linearGradient>

                <linearGradient id={`${gradientId}-dark`} x1="0%" y1="100%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#A98142" />
                    <stop offset="32%" stopColor="#D6B775" />
                    <stop offset="62%" stopColor="#F5DCA0" />
                    <stop offset="100%" stopColor="#B99554" />
                    {animated && (
                        <animateTransform
                            attributeName="gradientTransform"
                            type="translate"
                            values="0 0;0.12 -0.12;0 0;-0.12 0.12;0 0"
                            dur="12s"
                            repeatCount="indefinite"
                        />
                    )}
                </linearGradient>
            </defs>

            {/* 下段 */}
            <path
                d="M0 57.2185C9 51.88 19 43.505 28.875 42.755C42 41.38 51.625 46.88 62.7815 42.649C70.9934 40.7947 77.351 33.6424 80 26.755C72.3179 30.9934 65.9603 30.4636 59.8675 30.4636C56.6887 34.9669 52.7152 37.8808 46.3576 38.4106C37.8808 39.2053 32.1105 37.8808 26.1612 39.2053C18.5 40.9112 10.1843 45.7445 6.21536 49.7836C3.88069 52.1596 1.84436 54.6755 0 57.2185Z"
                fill={count >= 3 ? activeFill : inactiveFill}
            />

            {/* 中段 */}
            <path
                d="M0 57.2185C8.97618 39.7351 18.6209 33.3775 35.4967 28.8742C49.8013 25.4305 58.2781 21.7219 68.8742 13.245C66.2252 23.3113 60.1325 33.6424 50.3311 35.4967C42.649 37.351 34.1807 35.4967 26.1612 37.6159C13.402 41.5894 5.76363 49.2715 0 57.2185Z"
                fill={count >= 2 ? activeFill : inactiveFill}
            />

            {/* 上段 */}
            <path
                d="M0 57.2185C7.70065 39.4702 14.8204 16.6887 28.3462 9.27152C40.5298 3.44371 52.9801 7.68212 62.5166 0C59.6026 9.80132 56.1589 18.2781 48.2119 23.3113C40.5298 28.3444 30.5864 27.5497 23.1023 30.7285C12.4092 36.0265 5.76363 46.8874 0 57.2185Z"
                fill={count >= 1 ? activeFill : inactiveFill}
            />
        </svg>
    );
}
