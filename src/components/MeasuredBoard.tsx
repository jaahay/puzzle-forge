import type { ComponentChildren } from "preact";
import { usePuzzleViewportSize } from "./usePuzzleViewportSize";

// Keep the measurement column independent of the fitted board's width.
export const MeasuredBoard = ({ children, aspect = 1, minimum = 224 }: {
  children: ComponentChildren;
  aspect?: number;
  minimum?: number;
}) => {
  const { ref, blockSize } = usePuzzleViewportSize<HTMLDivElement>();
  return (
    <div ref={ref} style={{ width: "100%", minWidth: 0 }}>
      <div style={{
        width: "100%",
        maxWidth: blockSize ? Math.max(minimum, Math.floor(blockSize * aspect)) : undefined,
        marginInline: "auto",
      }}>
        {children}
      </div>
    </div>
  );
};
