interface ProgressBarProps {
  totalSteps?: number;
  currentIndex?: number;
}

export default function ProgressBar({ totalSteps = 3, currentIndex = 0 }: ProgressBarProps) {
  return (
    <>
      <div className="fixed left-0 right-0 top-0 z-10 h-[2px] bg-border">
        <div
          className="h-full bg-text-primary transition-all duration-500 ease-out"
          style={{ width: `${((currentIndex + 1) / totalSteps) * 100}%` }}
        />
      </div>
      <div className="relative z-[1] flex justify-center gap-1.5 pb-4 pt-14">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === currentIndex
                ? 'w-6 bg-text-primary'
                : i < currentIndex
                  ? 'w-1.5 bg-text-tertiary'
                  : 'w-1.5 bg-border'
            }`}
          />
        ))}
      </div>
    </>
  );
}
